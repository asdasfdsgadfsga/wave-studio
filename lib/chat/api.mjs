/** AI provider service shared by Hono on Pages and local Node.js. */

import { PRO_PROMPT, STREET_PROMPT } from './prompts.mjs';

const DEFAULT_STUDIO_PRICES = {
  vocal: '1 500 – 2 500 ₽ / час',
  mix: '3 000 – 7 000 ₽ / трек',
  beat: 'от 5 000 ₽'
};

const DAW_CONTEXT_ADDENDUM = '\n\nКОНТЕКСТ ТЕКУЩЕЙ СТРАНИЦЫ:\nПользователь уже находится внутри браузерной Wave DAW (app.html). Не предлагай ему «открыть DAW» и не добавляй тег [[NAV:daw]] — сразу помогай с созданием битов, паттернами (1–8 тактов), Drum Kit, Синтез, Мои звуки, эффектами Soft Clip и Halftime, а также экспортом в MP3.';

// Персистентный лимит в BOOKING_DB (25 сообщений/мин на IP), с fallback на in-memory Map
const chatRateBuckets = new Map();
async function hashIp(ip, salt) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}:${salt || 'wave-chat'}`));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
async function isChatRateLimited(request, env) {
  const ip = request?.headers?.get?.('CF-Connecting-IP');
  if (!ip) return false;
  const now = Date.now();
  const windowMs = 60_000;
  const limit = 25;

  if (env?.BOOKING_DB?.prepare) {
    try {
      const ipKey = await hashIp(ip, env.BOOKING_ADMIN_PASSWORD);
      const bucket = `chat:${ipKey}:${Math.floor(now / windowMs)}`;
      const row = await env.BOOKING_DB.prepare(
        'INSERT INTO booking_limits(key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count'
      ).bind(bucket, now + windowMs).first();
      if (row && Number(row.count) > limit) return true;
      return false;
    } catch {
      // Fallback to in-memory bucket if DB table is unavailable
    }
  }

  const prev = (chatRateBuckets.get(ip) || []).filter(ts => now - ts < windowMs);
  if (prev.length >= limit) {
    chatRateBuckets.set(ip, prev);
    return true;
  }
  prev.push(now);
  chatRateBuckets.set(ip, prev);
  if (chatRateBuckets.size > 500) {
    for (const [k, arr] of chatRateBuckets) {
      if (!arr.length || now - arr[arr.length - 1] >= windowMs) chatRateBuckets.delete(k);
    }
  }
  return false;
}

async function loadStudioPricesContext(env) {
  if (!env?.BOOKING_DB?.prepare) return '';
  try {
    let prices = { ...DEFAULT_STUDIO_PRICES };
    const row = await env.BOOKING_DB.prepare("SELECT value FROM booking_settings WHERE key='prices'").first();
    if (row?.value) {
      const parsed = JSON.parse(row.value);
      if (parsed && typeof parsed === 'object') {
        prices = { ...prices, ...parsed };
      }
    }
    return `\n\nАКТУАЛЬНЫЙ ПРАЙС ИЗ БАЗЫ СТУДИИ (проверенные публичные цены):\n- Запись вокала: ${prices.vocal}\n- Сведение и мастеринг: ${prices.mix}\n- Написание бита: ${prices.beat}\nПри вопросе о ценах смело называй эти цифры и направляй в раздел услуг [[NAV:services]] или бронирования [[NAV:booking]].`;
  } catch {
    return '';
  }
}

function cleanPlainReply(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  let lines = rawText.split('\n');
  let resultLines = [];

  for (let line of lines) {
    let trimmed = line.trim();
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      if (/^\|[-:\s|]+\|$/.test(trimmed)) continue;
      let cells = trimmed
        .slice(1, -1)
        .split('|')
        .map(c => c.trim())
        .filter(c => c.length > 0);
      if (cells.length > 0) {
        resultLines.push(cells.join('. '));
      }
      continue;
    }
    resultLines.push(line);
  }

  let text = resultLines.join('\n');
  text = text.replaceAll('**', '');
  text = text.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
  text = text.replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, '');
  text = text.replace(/\n{3,}/g, '\n\n');

  return text.trim();
}

export async function handleChat(context) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'application/json; charset=utf-8',
  };

  try {
    const { request, env } = context;
    if (await isChatRateLimited(request, env)) {
      return new Response(JSON.stringify({ error: 'Слишком много сообщений. Подождите минуту.' }), {
        status: 429,
        headers: corsHeaders,
      });
    }
    const body = context.input ?? await request.json().catch(() => ({}));
    const { message, history = [], mode = 'pro' } = body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return new Response(JSON.stringify({ error: 'Поле message обязательно' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const isStreet = mode === 'street' || mode === 'poselok';
    let systemPrompt = isStreet ? STREET_PROMPT : PRO_PROMPT;
    if (mode === 'daw') {
      systemPrompt += DAW_CONTEXT_ADDENDUM;
    }
    const pricesContext = await loadStudioPricesContext(env);
    if (pricesContext) {
      systemPrompt += pricesContext;
    }

    const messages = [{ role: 'system', content: systemPrompt }];
    if (Array.isArray(history)) {
      history.slice(-10).forEach(h => {
        if (h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string') {
          messages.push({ role: h.role, content: h.content.trim() });
        }
      });
    }
    messages.push({ role: 'user', content: message.trim() });

    // 1. Попытка вызова Google Gemini (основной быстрый и мощный провайдер)
    const geminiKey = env?.GEMINI_API_KEY;

    if (geminiKey) {
      const geminiContents = [];
      if (Array.isArray(history)) {
        history.slice(-8).forEach(h => {
          if (h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string') {
            geminiContents.push({
              role: h.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: h.content.trim() }]
            });
          }
        });
      }
      geminiContents.push({
        role: 'user',
        parts: [{ text: message.trim() }]
      });

      const geminiPayload = {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: geminiContents,
        generationConfig: {
          temperature: 0.75,
          maxOutputTokens: 480
        }
      };

      const candidateModels = ['gemini-3.1-flash-lite', 'gemini-3.5-flash'];
      for (const gModel of candidateModels) {
        try {
          const gUrl = `https://generativelanguage.googleapis.com/v1beta/models/${gModel}:generateContent?key=${geminiKey}`;
          const gResp = await fetch(gUrl, {
            method: 'POST',
            signal: AbortSignal.timeout(15000),
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(geminiPayload)
          });
          if (gResp.ok) {
            const gData = await gResp.json();
            const gText = gData.candidates?.[0]?.content?.parts?.[0]?.text;
            if (gText && gText.trim()) {
              return new Response(JSON.stringify({ reply: cleanPlainReply(gText.trim()), provider: 'gemini' }), {
                status: 200,
                headers: corsHeaders,
              });
            }
          }
        } catch (gErr) {
          console.warn('Gemini provider unavailable');
        }
      }
    }

    // 2. Резервный вызов Groq / OpenAI (если Gemini недоступен)
    const apiKey = env?.OPENAI_API_KEY;
    if (!apiKey) {
      return Response.json({ error: 'AI-консультант временно недоступен.' }, { status: 503 });
    }
    const baseUrl = env?.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1';
    const model = env?.OPENAI_MODEL || 'qwen/qwen3.8-27b';

    let groqResp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: 0.7,
        max_tokens: 480,
      }),
    });

    // При лимите 429 автоматически переключаемся на резервную модель
    if (groqResp.status === 429) {
      groqResp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-20b',
          messages: messages,
          temperature: 0.7,
          max_tokens: 380,
        }),
      });
    }

    if (!groqResp.ok) {
      throw new Error('LLM provider unavailable');
    }

    const data = await groqResp.json();
    const rawReply = data.choices?.[0]?.message?.content || 'К сожалению, не удалось получить ответ.';
    const cleanReply = cleanPlainReply(rawReply);

    return new Response(JSON.stringify({ reply: cleanReply, provider: 'groq' }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    console.error('Chat provider request failed');
    return new Response(JSON.stringify({ error: 'AI-консультант временно недоступен. Попробуйте позже.' }), {
      status: 502,
      headers: corsHeaders,
    });
  }
}

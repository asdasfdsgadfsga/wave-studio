// Block direct public access to server source code, prompts, migrations, tests, and build configs
// because Cloudflare Pages serves static assets from the repository root.
const PRIVATE_ROOTS = new Set([
  'backend',
  'server',
  'lib',
  'src',
  'migrations',
  'tests',
  'docs',
  'tools',
  'functions',
  'node_modules',
  'archive',
  'coursework',
  'hono-roastlab',
  '!доки',
]);

const PRIVATE_FILES = new Set([
  'package.json',
  'package-lock.json',
  'vite.config.mjs',
  'booking.env.example',
  'ai_guide.md',
  'readme.md',
  'generate-samples.js',
]);

export function isPrivatePath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname || '/');
  } catch {
    return true;
  }
  const parts = decoded.split('/').filter(Boolean);
  if (parts.length === 0) return false;
  if (parts.some(p => p.startsWith('.') || p.includes('\\') || p.includes(':'))) return true;
  const first = parts[0].toLowerCase();
  if (PRIVATE_ROOTS.has(first)) return true;
  if (parts.length === 1 && PRIVATE_FILES.has(first)) return true;
  const last = parts[parts.length - 1];
  if (/\.env(?:\.|$)/i.test(last)) return true;
  return false;
}

export function onRequest(context) {
  const url = new URL(context.request.url);
  if (isPrivatePath(url.pathname)) {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  return context.next();
}

'use strict';

/* =============================================================
   1. AUDIO ENGINE CONTEXT
   ============================================================= */
let AC = null, masterGain = null, masterBus = null, softClip = null;
let drumBus = null, drumEQ_L = null, drumEQ_M = null, drumEQ_H = null;
let pianoBus = null, pianoEQ_L = null, pianoEQ_M = null, pianoEQ_H = null;
let fxBus = null, fxEQ_L = null, fxEQ_M = null, fxEQ_H = null;
let masterEQ_L = null, masterEQ_M = null, masterEQ_H = null;

let masterAnalyser = null, drumAnalyser = null, pianoAnalyser = null, fxAnalyser = null;
let masterAnalyserL = null, masterAnalyserR = null;
let drumAnalyserL = null, drumAnalyserR = null;
let pianoAnalyserL = null, pianoAnalyserR = null;
let fxAnalyserL = null, fxAnalyserR = null;
let masterSplitter = null, drumSplitter = null, pianoSplitter = null, fxSplitter = null;
let activeNodes = new Set();

function initAC() {
  if (AC) {
    if (AC.state === 'suspended') AC.resume();
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  AC = new AudioCtx();

  // 1. Master Output Gain & Master EQ (Calibrated for clean 0 dBFS headroom)
  masterGain = AC.createGain();
  masterGain.gain.value = 0.80;

  masterBus = AC.createGain();
  masterBus.gain.value = 0.80;
  masterEQ_L = AC.createBiquadFilter(); masterEQ_L.type = 'lowshelf'; masterEQ_L.frequency.value = 100;
  masterEQ_M = AC.createBiquadFilter(); masterEQ_M.type = 'peaking'; masterEQ_M.frequency.value = 1000; masterEQ_M.Q.value = 1.0;
  masterEQ_H = AC.createBiquadFilter(); masterEQ_H.type = 'highshelf'; masterEQ_H.frequency.value = 5000;

  masterBus.connect(masterEQ_L);
  masterEQ_L.connect(masterEQ_M);
  masterEQ_M.connect(masterEQ_H);
  masterEQ_H.connect(masterGain);

  // 2. Drum Submix Bus & 3-Band EQ (Headroom for summing percussion elements)
  drumBus = AC.createGain();
  drumBus.gain.value = 0.75;
  drumEQ_L = AC.createBiquadFilter(); drumEQ_L.type = 'lowshelf'; drumEQ_L.frequency.value = 100;
  drumEQ_M = AC.createBiquadFilter(); drumEQ_M.type = 'peaking'; drumEQ_M.frequency.value = 1000; drumEQ_M.Q.value = 1.0;
  drumEQ_H = AC.createBiquadFilter(); drumEQ_H.type = 'highshelf'; drumEQ_H.frequency.value = 5000;
  drumBus.connect(drumEQ_L);
  drumEQ_L.connect(drumEQ_M);
  drumEQ_M.connect(drumEQ_H);
  drumEQ_H.connect(masterBus);

  // 3. Piano Roll Submix Bus & 3-Band EQ (Headroom for polyphonic chords)
  pianoBus = AC.createGain();
  pianoBus.gain.value = 0.72;
  pianoEQ_L = AC.createBiquadFilter(); pianoEQ_L.type = 'lowshelf'; pianoEQ_L.frequency.value = 100;
  pianoEQ_M = AC.createBiquadFilter(); pianoEQ_M.type = 'peaking'; pianoEQ_M.frequency.value = 1000; pianoEQ_M.Q.value = 1.0;
  pianoEQ_H = AC.createBiquadFilter(); pianoEQ_H.type = 'highshelf'; pianoEQ_H.frequency.value = 5000;
  pianoBus.connect(pianoEQ_L);
  pianoEQ_L.connect(pianoEQ_M);
  pianoEQ_M.connect(pianoEQ_H);
  pianoEQ_H.connect(masterBus);

  // 4. FX Submix Bus & 3-Band EQ
  fxBus = AC.createGain();
  fxBus.gain.value = 0.75;
  fxEQ_L = AC.createBiquadFilter(); fxEQ_L.type = 'lowshelf'; fxEQ_L.frequency.value = 100;
  fxEQ_M = AC.createBiquadFilter(); fxEQ_M.type = 'peaking'; fxEQ_M.frequency.value = 1000; fxEQ_M.Q.value = 1.0;
  fxEQ_H = AC.createBiquadFilter(); fxEQ_H.type = 'highshelf'; fxEQ_H.frequency.value = 5000;
  fxBus.connect(fxEQ_L);
  fxEQ_L.connect(fxEQ_M);
  fxEQ_M.connect(fxEQ_H);
  fxEQ_H.connect(masterBus);

  // 5. Studio Master Limiter & Musical Soft Clipper (Eliminates clipping and flutter)
  softClip = AC.createWaveShaper();
  softClip.curve = softClipOn ? buildClipCurve() : null;
  const limiter = AC.createDynamicsCompressor();
  limiter.threshold.value = -1.5; // -1.5 dBFS clean headroom
  limiter.knee.value = 8.0;       // Smooth musical knee prevents clicks/crackle
  limiter.ratio.value = 16.0;     // Transparent brickwall protection
  limiter.attack.value = 0.006;   // 6ms attack prevents cutting into bass wave cycles (no farting/flutter!)
  limiter.release.value = 0.18;   // 180ms smooth musical envelope decay

  masterGain.connect(softClip);
  softClip.connect(limiter);
  limiter.connect(AC.destination);

  // 6. Stereo Metering Splitters & Analysers (L & R per channel for live stereogram)
  const mkStereoAnalyserPair = (sourceNode) => {
    const splitter = AC.createChannelSplitter(2);
    const aL = AC.createAnalyser(); aL.fftSize = 256; aL.smoothingTimeConstant = 0.75;
    const aR = AC.createAnalyser(); aR.fftSize = 256; aR.smoothingTimeConstant = 0.75;
    sourceNode.connect(splitter);
    splitter.connect(aL, 0);
    splitter.connect(aR, 1);
    return { splitter, aL, aR };
  };

  const mStereo = mkStereoAnalyserPair(limiter);
  masterSplitter = mStereo.splitter; masterAnalyserL = mStereo.aL; masterAnalyserR = mStereo.aR;
  masterAnalyser = masterAnalyserL;

  const dStereo = mkStereoAnalyserPair(drumEQ_H);
  drumSplitter = dStereo.splitter; drumAnalyserL = dStereo.aL; drumAnalyserR = dStereo.aR;
  drumAnalyser = drumAnalyserL;

  const pStereo = mkStereoAnalyserPair(pianoEQ_H);
  pianoSplitter = pStereo.splitter; pianoAnalyserL = pStereo.aL; pianoAnalyserR = pStereo.aR;
  pianoAnalyser = pianoAnalyserL;

  const fStereo = mkStereoAnalyserPair(fxEQ_H);
  fxSplitter = fStereo.splitter; fxAnalyserL = fStereo.aL; fxAnalyserR = fStereo.aR;
  fxAnalyser = fxAnalyserL;
}

document.addEventListener('click', () => initAC(), { once: true });
document.addEventListener('keydown', () => initAC(), { once: true });

// Studio transparent tape saturation soft-clipper curve
function buildClipCurve() {
  const n = 1024, c = new Float32Array(n);
  const threshold = 0.72;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    const ax = Math.abs(x);
    if (ax <= threshold) {
      c[i] = x;
    } else {
      const over = (ax - threshold) / (1.0 - threshold);
      const sat = threshold + (1.0 - threshold) * (over - Math.pow(over, 3) / 3.0) * 1.5;
      c[i] = Math.sign(x) * Math.min(0.98, sat);
    }
  }
  return c;
}

// Peak normalizer for imported sample buffers to prevent digital clipping
function normalizeBuffer(buf, targetPeak = 0.88) {
  if (!buf) return buf;
  let maxPeak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const data = buf.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const abs = Math.abs(data[i]);
      if (abs > maxPeak) maxPeak = abs;
    }
  }
  if (maxPeak > 0.90) {
    const scale = targetPeak / maxPeak;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < data.length; i++) {
        data[i] *= scale;
      }
    }
  }
  return buf;
}

function mkGain(vol) { const g = AC.createGain(); g.gain.value = vol; return g; }
function mkPan(pan) { const p = AC.createStereoPanner(); p.pan.value = pan / 100; return p; }
function chain(...nodes) {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  return nodes;
}

/* =============================================================
   2. SYNTHESIZER & DRUM SOUNDS (CALIBRATED & NORMALIZED)
   ============================================================= */
function synthKick(t, vol = 0.75, pitch = 0) {
  initAC();
  const o = AC.createOscillator(), g = mkGain(0.001), pan = mkPan(0);
  chain(o, g, pan, drumBus);
  const f = 145 * Math.pow(2, pitch / 12);
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(f * 0.28, 28), t + 0.08);
  const kickLevel = vol * 0.72;
  g.gain.setValueAtTime(kickLevel, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
  o.start(t); o.stop(t + 0.5);
}

function synthSnare(t, vol = 0.70) {
  initAC();
  const sr = AC.sampleRate, buf = AC.createBuffer(1, Math.floor(sr * 0.2), sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = AC.createBufferSource();
  src.buffer = buf;
  const filt = AC.createBiquadFilter();
  filt.type = 'bandpass'; filt.frequency.value = 2800; filt.Q.value = 1.0;
  const g = mkGain(0.001);
  chain(src, filt, g, drumBus);
  const snareNoise = vol * 0.62;
  g.gain.setValueAtTime(snareNoise, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
  src.start(t); activeNodes.add(src);
  src.onended = () => activeNodes.delete(src);

  // Body tone for punch & clarity
  const osc = AC.createOscillator(), oscG = mkGain(0.001);
  osc.frequency.setValueAtTime(185, t);
  osc.frequency.exponentialRampToValueAtTime(80, t + 0.08);
  const snareTone = vol * 0.38;
  oscG.gain.setValueAtTime(snareTone, t);
  oscG.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
  chain(osc, oscG, drumBus);
  osc.start(t); osc.stop(t + 0.13);
}

function synthHihat(t, open = false, vol = 0.45) {
  initAC();
  const mix = AC.createGain(), filt = AC.createBiquadFilter();
  filt.type = 'highpass'; filt.frequency.value = 7500;
  filt.connect(mix); mix.connect(drumBus);
  const d = open ? 0.35 : 0.055;
  [210, 340, 570, 780].forEach(fr => {
    const o = AC.createOscillator(); o.type = 'square'; o.frequency.value = fr * 8;
    o.connect(filt);
    o.start(t); o.stop(t + d);
  });
  mix.gain.setValueAtTime(vol * 0.16, t);
  mix.gain.exponentialRampToValueAtTime(0.0005, t + d);
}

function synthBass808(t, ch) {
  initAC();
  if (ch.cutItself && ch.lastSrc) {
    try { ch.lastSrc.stop(t); } catch(e){}
    ch.lastSrc = null;
  }
  const o = AC.createOscillator(), g = mkGain(0.001), pan = mkPan(ch.pan);
  chain(o, g, pan, drumBus);
  o.type = 'sine';
  const base = 50 * Math.pow(2, ch.pitch / 12);
  o.frequency.setValueAtTime(base, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(base * 0.55, 1), t + 0.28);
  const bassLevel = ch.volume * 0.65;
  g.gain.setValueAtTime(bassLevel, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 1.35);
  o.start(t); o.stop(t + 1.4);
  ch.lastSrc = o;
}

function playSampleBuf(buf, ch, t) {
  initAC();
  if (ch.cutItself && ch.lastSrc) {
    try { ch.lastSrc.stop(t); } catch(e){}
    ch.lastSrc = null;
  }
  const src = AC.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = Math.pow(2, ch.pitch / 12) * (halftimeOn ? 0.5 : 1);
  const g = mkGain(ch.volume * 0.78), pan = mkPan(ch.pan);
  chain(src, g, pan, drumBus);
  src.start(t); activeNodes.add(src);
  src.onended = () => activeNodes.delete(src);
  if (ch.cutItself) ch.lastSrc = src;
}

function triggerCh(ch, t) {
  initAC();
  if (window.WaveStudio?.previewDrum) return window.WaveStudio.previewDrum(ch, t);
  if (ch.sampleBuf) { playSampleBuf(ch.sampleBuf, ch, t); return; }
  switch (ch.synthType) {
    case 'kick':    synthKick(t, ch.volume, ch.pitch); break;
    case 'snare':   synthSnare(t, ch.volume); break;
    case 'hihat':   synthHihat(t, false, ch.volume); break;
    case 'openhat': synthHihat(t, true,  ch.volume); break;
    case 'bass808': synthBass808(t, ch); break;
  }
}

/* =============================================================
   3. PIANO ROLL SOUND ENGINE (CUSTOM SAMPLES & SYNTH PRESETS)
   ============================================================= */
const NOTE_MAP = { C:0, Db:1, D:2, Eb:3, E:4, F:5, Gb:6, G:7, Ab:8, A:9, Bb:10, B:11 };
function noteFreq(full) {
  const m = full.match(/^([A-G]b?)(\d)$/); if (!m) return 440;
  return 440 * Math.pow(2, (parseInt(m[2], 10) - 4) + (NOTE_MAP[m[1]] - 9) / 12);
}
function noteToMidi(full) {
  const m = full.match(/^([A-G]b?)(\d)$/); if (!m) return 60;
  const noteIndex = NOTE_MAP[m[1]] ?? 0;
  const octave = parseInt(m[2], 10);
  return (octave + 1) * 12 + noteIndex;
}

let prCustomSampleBuf = null;
let prCustomSampleName = '';
let prPresetType = 'synth_pluck'; // synth_pluck, synth_lead, synth_808, synth_bell, custom

// Play note (custom sample or synth preset)
function playPianoNoteSound(fullNote, dur = 0.45, time = null) {
  initAC();
  if (window.WaveStudio?.previewNote) return window.WaveStudio.previewNote(fullNote, dur, time);
  const t = (time !== null && time !== undefined) ? time : AC.currentTime;

  // 1. If custom sample is active, play it pitched chromatically (C4 = 60 is root 1.0x)
  if (prPresetType === 'custom' && prCustomSampleBuf) {
    const src = AC.createBufferSource();
    src.buffer = prCustomSampleBuf;
    const semitonesFromC4 = noteToMidi(fullNote) - 60;
    src.playbackRate.value = Math.pow(2, semitonesFromC4 / 12) * (halftimeOn ? 0.5 : 1);
    
    const g = mkGain(0.68);
    const hold = Math.max(0.08, dur * stepSec());
    g.gain.setValueAtTime(0.68, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + hold + 0.1);
    chain(src, g, pianoBus);
    src.start(t);
    activeNodes.add(src);
    src.onended = () => activeNodes.delete(src);
    try { src.stop(t + hold + 0.15); } catch(e){}
    return;
  }

  // 2. Synthesizer presets
  const freq = noteFreq(fullNote) * (halftimeOn ? 0.5 : 1);
  if (!freq) return;

  const o = AC.createOscillator(), g = mkGain(0.001), filt = AC.createBiquadFilter();
  chain(o, filt, g, pianoBus);

  const noteDuration = Math.max(0.06, dur * stepSec() * 0.95);

  switch (prPresetType) {
    case 'synth_lead':
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(2800, t);
      filt.Q.value = 1.2;
      g.gain.linearRampToValueAtTime(0.25, t + 0.015);
      g.gain.setValueAtTime(0.22, t + noteDuration * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.05);
      break;

    case 'synth_808':
      o.type = 'sine';
      o.frequency.setValueAtTime(Math.min(freq, 220), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(freq * 0.4, 25), t + 0.1);
      filt.type = 'lowpass';
      filt.frequency.value = 800;
      g.gain.linearRampToValueAtTime(0.35, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.2);
      break;

    case 'synth_bell':
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      filt.type = 'highpass';
      filt.frequency.value = 350;
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.35);
      break;

    case 'synth_pluck':
    default:
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(3200, t);
      filt.frequency.exponentialRampToValueAtTime(300, t + Math.min(0.25, noteDuration));
      filt.Q.value = 1.5;
      g.gain.linearRampToValueAtTime(0.26, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.03);
      break;
  }

  o.start(t);
  activeNodes.add(o);
  o.onended = () => activeNodes.delete(o);
  o.stop(t + noteDuration + 0.4);
}

/* =============================================================
   4. DYNAMIC BARS CONFIGURATION (1, 2, 4, 8 BARS)
   ============================================================= */
let barsCount = 1; // Default: 1 bar = 16 steps
function getStepsCount() { return barsCount * 16; }

const INSTS = [
  { name: 'Kick',     synthType: 'kick' },
  { name: 'Snare',    synthType: 'snare' },
  { name: 'Hi-Hat',   synthType: 'hihat' },
  { name: 'Open Hat', synthType: 'openhat' },
  { name: '808 Bass', synthType: 'bass808' },
];

let channels = INSTS.map((inst, i) => ({
  id: i,
  name: inst.name,
  synthType: inst.synthType,
  sampleBuf: null,
  steps: new Array(16).fill(false),
  volume: inst.synthType === 'bass808' ? 0.82 : (inst.synthType.includes('hat') ? 0.45 : 0.78),
  pitch: 0,
  pan: 0,
  cutItself: inst.synthType === 'bass808',
  lastSrc: null,
}));

let PR_NOTES = []; // { fullNote, step, duration }
let cellWidth = 54;
let cellHeight = 22;

const NOTE_NAMES = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const ALL_NOTES = [];
for (let oct = 6; oct >= 2; oct--) {
  for (let n = NOTE_NAMES.length - 1; n >= 0; n--) {
    ALL_NOTES.push({
      name: NOTE_NAMES[n],
      oct,
      full: NOTE_NAMES[n] + oct,
      isBlack: NOTE_NAMES[n].includes('b')
    });
  }
}

/* =============================================================
   5. TRANSPORT & TIMING ENGINE
   ============================================================= */
let bpm = 140, halftimeOn = false, softClipOn = false;
let playing = false, paused = false;
let startAcTime = 0;
let startElapsed = 0;
let schedulerHandle = null;
let rafHandle = null;
const LOOKAHEAD = 0.12;

function stepSec() { return (60 / bpm / 4) * (halftimeOn ? 2 : 1); }
function loopSec() { return window.WaveStudio?.duration() ?? stepSec() * getStepsCount(); }

let nextScheduleTime = 0;
let nextScheduleStep = 0;

function scheduleStep(step, t) {
  // 1. Drum channel steps
  channels.forEach(ch => {
    if (ch.steps[step]) triggerCh(ch, t);
  });
  // 2. Piano roll notes
  PR_NOTES.forEach(n => {
    if (n.step === step) {
      playPianoNoteSound(n.fullNote, n.duration, t);
    }
  });
}

function scheduleAhead() {
  if (window.WaveStudio) return window.WaveStudio.schedule();
  if (!AC) return;
  const ahead = AC.currentTime + LOOKAHEAD;
  const total = getStepsCount();
  while (nextScheduleTime < ahead) {
    scheduleStep(nextScheduleStep, nextScheduleTime);
    nextScheduleTime += stepSec();
    nextScheduleStep = (nextScheduleStep + 1) % total;
  }
}

function startScheduler() {
  clearInterval(schedulerHandle);
  schedulerHandle = setInterval(scheduleAhead, 25);
}
function stopScheduler() { clearInterval(schedulerHandle); schedulerHandle = null; }

function getElapsed() {
  if (!AC) return 0;
  if (playing) return startElapsed + (AC.currentTime - startAcTime);
  return startElapsed;
}

function rafLoop() {
  if (!playing) return;
  const el = getElapsed();
  const ls = loopSec();
  const frac = (el % ls) / ls;

  drawPlayheads(frac);
  updateTimer(el);
  rafHandle = requestAnimationFrame(rafLoop);
}

function drawPlayheads(frac) {
  if (window.WaveStudio) {
    window.WaveStudio.draw(frac);
    frac = window.WaveStudio.editorFraction(frac);
  }
  const total = getStepsCount();
  const currentStepIndex = Math.floor(frac * total);

  // 1. Drum Playhead & highlight
  if (document.getElementById('ws-drums').classList.contains('active')) {
    const firstRow = document.querySelector('.steps-row');
    if (firstRow) {
      const rx = firstRow.getBoundingClientRect();
      const wx = document.getElementById('ws-drums').getBoundingClientRect();
      const left = rx.left - wx.left + frac * rx.width;
      setPlayhead('ph-drums', left, true);
    }
    document.querySelectorAll('.step').forEach(s => {
      s.classList.toggle('cur', parseInt(s.dataset.si, 10) === currentStepIndex);
    });
  }

  // 2. Piano Roll Playhead
  if (document.getElementById('ws-piano').classList.contains('active')) {
    const gs = document.getElementById('pr-gs');
    const sl = gs ? gs.scrollLeft : 0;
    const left = 76 + (frac * total * cellWidth) - sl;
    setPlayhead('ph-piano', left, true);
  }
}

function setPlayhead(id, left, show) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.display = show ? 'block' : 'none';
  el.style.left = left + 'px';
}
function hideAllPlayheads() {
  ['ph-drums','ph-piano'].forEach(id => setPlayhead(id, 0, false));
  document.querySelectorAll('.step').forEach(s => s.classList.remove('cur'));
}

function updateTimer(elapsed) {
  const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
  const s = Math.floor(elapsed % 60).toString().padStart(2, '0');
  const ms = Math.floor((elapsed % 1) * 100).toString().padStart(2, '0');
  document.getElementById('t-timer').textContent = `${m}:${s}:${ms}`;
}

function doPlay() {
  initAC();
  if (playing) return;
  startAcTime = AC.currentTime;
  if (!paused) { startElapsed = 0; nextScheduleStep = 0; }
  nextScheduleTime = AC.currentTime + 0.02;
  window.WaveStudio?.preparePlay();
  playing = true; paused = false;

  scheduleAhead();
  startScheduler();
  rafHandle = requestAnimationFrame(rafLoop);

  document.getElementById('btn-play').classList.add('on-play');
  document.getElementById('btn-pause').classList.remove('on-pause');
  document.getElementById('btn-stop').classList.remove('on-stop');
}

function doPause() {
  if (!playing) return;
  stopScheduler();
  cancelAnimationFrame(rafHandle);
  startElapsed = getElapsed();
  playing = false; paused = true;
  activeNodes.forEach(n => { try { n.stop(); } catch(e){} });
  activeNodes.clear();

  document.getElementById('btn-play').classList.remove('on-play');
  document.getElementById('btn-pause').classList.add('on-pause');
  hideAllPlayheads();
}

function doStop() {
  stopScheduler();
  cancelAnimationFrame(rafHandle);
  playing = false; paused = false;
  startElapsed = 0; nextScheduleStep = 0; nextScheduleTime = 0;

  activeNodes.forEach(n => { try { n.stop(); } catch(e){} });
  activeNodes.clear();

  document.getElementById('btn-play').classList.remove('on-play');
  document.getElementById('btn-pause').classList.remove('on-pause');
  document.getElementById('btn-stop').classList.add('on-stop');
  hideAllPlayheads();
  const timer = document.getElementById('t-timer');
  if (timer) timer.textContent = '00:00:00';
  window.WaveStudio?.stopped();
}

document.getElementById('btn-play').addEventListener('click', doPlay);
document.getElementById('btn-pause').addEventListener('click', doPause);
document.getElementById('btn-stop').addEventListener('click', doStop);
const bpmInpEl = document.getElementById('bpm-inp');
bpmInpEl.addEventListener('input', e => {
  const parsed = parseInt(e.target.value, 10);
  if (Number.isFinite(parsed)) {
    bpm = Math.min(280, Math.max(40, parsed));
  }
});
const syncBpmInput = () => {
  const parsed = parseInt(bpmInpEl.value, 10);
  bpm = Math.min(280, Math.max(40, Number.isFinite(parsed) ? parsed : 140));
  bpmInpEl.value = bpm;
};
bpmInpEl.addEventListener('change', syncBpmInput);
bpmInpEl.addEventListener('blur', syncBpmInput);

document.addEventListener('keydown', e => {
  const realTarget = (e.composedPath && e.composedPath()[0]) || e.target;
  if (e.target && e.target.id === 'wave-ai-chat-root') return;
  if (realTarget && realTarget.closest && realTarget.closest('input,select,textarea,[contenteditable=true]')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    playing ? doPause() : doPlay();
  }
});

/* =============================================================
   6. BARS SELECTOR LOGIC (1, 2, 4, 8 BARS)
   ============================================================= */
function setBars(newBars) {
  if (barsCount === newBars) return;
  barsCount = newBars;
  const total = getStepsCount();

  // 1. Update buttons state
  document.querySelectorAll('.bar-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.bars, 10) === barsCount);
  });

  // 2. Update drum channels steps array
  channels.forEach(ch => {
    const old = ch.steps;
    ch.steps = new Array(total).fill(false);
    for (let i = 0; i < Math.min(old.length, total); i++) {
      ch.steps[i] = old[i];
    }
  });

  // 3. Update badges
  const badge = document.getElementById('drum-bars-badge');
  if (badge) badge.textContent = `${barsCount} ${barsCount === 1 ? 'такт' : (barsCount < 5 ? 'такта' : 'тактов')} (${total} шагов)`;

  // 4. Rebuild UI for both Drum and Piano Roll
  buildDrumUI();
  buildPianoRollTimeline();
  buildPianoRollGrid();

  // If playing, reset scheduler step wrap
  if (!window.WaveStudio && nextScheduleStep >= total) nextScheduleStep = 0;
}

document.querySelectorAll('.bar-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const b = parseInt(btn.dataset.bars, 10);
    setBars(b);
  });
});

/* =============================================================
   7. FX BUTTONS
   ============================================================= */
document.getElementById('btn-clip').addEventListener('click', () => {
  softClipOn = !softClipOn;
  if (softClip) softClip.curve = softClipOn ? buildClipCurve() : null;
  document.getElementById('btn-clip').classList.toggle('on', softClipOn);
});

document.getElementById('btn-half').addEventListener('click', () => {
  halftimeOn = !halftimeOn;
  document.getElementById('btn-half').classList.toggle('on', halftimeOn);
});

/* =============================================================
   8. WORKSPACE & BROWSER TABS
   ============================================================= */
document.querySelectorAll('.work-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.work-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.ws').forEach(w => w.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.ws).classList.add('active');
  });
});

document.querySelectorAll('.br-tab').forEach(t => {
  t.addEventListener('click', () => {
    document.querySelectorAll('.br-tab').forEach(x => x.classList.remove('active'));
    document.querySelectorAll('.br-panel').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    document.getElementById(t.dataset.p).classList.add('active');
  });
});

/* =============================================================
   9. DRUM SEQUENCER UI BUILDER
   ============================================================= */
function buildDrumUI() {
  const wrap = document.getElementById('drum-wrap');
  wrap.innerHTML = '';
  const total = getStepsCount();

  // Timeline bar markers above rows
  const header = document.createElement('div');
  header.className = 'drum-timeline-header';
  for (let b = 1; b <= barsCount; b++) {
    const m = document.createElement('div');
    m.className = 'drum-bar-marker';
    m.textContent = `ТАКТ ${b}`;
    // Match the compact 30px steps and 4px gaps in daw/studio.css.
    m.style.width = (16 * 34 + 16) + 'px';
    header.appendChild(m);
  }
  wrap.appendChild(header);

  // Rows for each drum channel
  channels.forEach(ch => {
    const row = document.createElement('div');
    row.className = 'drum-row';

    // Channel Info Card
    const info = document.createElement('div');
    info.className = 'ch-info';
    info.innerHTML = `
      <span class="ch-name"></span>
      <div class="ch-actions">
        <button class="ch-btn ch-btn-settings" title="Настройки звука (Volume, Pitch, Pan)">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </button>
        <button class="ch-btn ch-btn-del" title="Удалить звук из паттерна">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    `;
    
    info.querySelector('.ch-name').textContent = ch.name;
    info.querySelector('.ch-name').title = ch.name;
    for (const [key, text, title] of [['muted', 'M', 'Отключить канал'], ['solo', 'S', 'Соло канала']]) {
      const toggle = document.createElement('button');
      toggle.className = 'ch-btn studio-channel-toggle';
      toggle.textContent = text;
      toggle.title = title;
      toggle.setAttribute('aria-label', `${title}: ${ch.name}`);
      toggle.setAttribute('aria-pressed', String(!!ch[key]));
      toggle.addEventListener('click', e => { e.stopPropagation(); window.WaveStudio?.toggleChannel(ch, key); });
      info.querySelector('.ch-actions').insertBefore(toggle, info.querySelector('.ch-btn-settings'));
    }
    info.addEventListener('click', e => {
      if (e.target.closest('.ch-btn-del')) return;
      openChanPopup(ch.id, info.getBoundingClientRect());
    });

    const delBtn = info.querySelector('.ch-btn-del');
    if (delBtn) {
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        const idx = channels.indexOf(ch);
        if (idx !== -1) {
          channels.splice(idx, 1);
          buildDrumUI();
        }
      });
    }

    makeDrumDrop(info, ch, info);

    // Steps Row
    const stepsRow = document.createElement('div');
    stepsRow.className = 'steps-row';

    for (let i = 0; i < total; i++) {
      // Gap between beats (every 4 steps) and bars (every 16 steps)
      if (i > 0) {
        if (i % 16 === 0) {
          const barGap = document.createElement('div');
          barGap.className = 'bar-gap';
          stepsRow.appendChild(barGap);
        } else if (i % 4 === 0) {
          const beatGap = document.createElement('div');
          beatGap.className = 'beat-gap';
          stepsRow.appendChild(beatGap);
        }
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'step' + (ch.steps[i] ? ' on' : '');
      btn.dataset.si = i;
      btn.title = `Шаг ${i + 1}`;
      btn.setAttribute('aria-label', `${ch.name}, шаг ${i + 1}`);
      btn.setAttribute('aria-pressed', String(ch.steps[i]));

      btn.addEventListener('click', () => {
        initAC();
        ch.steps[i] = !ch.steps[i];
        btn.classList.toggle('on', ch.steps[i]);
        btn.setAttribute('aria-pressed', String(ch.steps[i]));
        if (ch.steps[i]) triggerCh(ch, AC.currentTime + 0.01);
      });

      makeDrumDrop(btn, ch, info);
      stepsRow.appendChild(btn);
    }

    row.appendChild(info);
    row.appendChild(stepsRow);
    wrap.appendChild(row);
  });
}

// Clear Drum Pattern
document.getElementById('btn-clear-drums').addEventListener('click', () => {
  channels.forEach(ch => ch.steps.fill(false));
  buildDrumUI();
});

// Preset: Trap Beat
document.getElementById('btn-preset-trap').addEventListener('click', () => {
  const total = getStepsCount();
  channels.forEach(ch => ch.steps.fill(false));

  for (let b = 0; b < barsCount; b++) {
    const o = b * 16;
    // Kick on 0, 10
    if (channels[0]) { channels[0].steps[o + 0] = true; if (o + 10 < total) channels[0].steps[o + 10] = true; }
    // Snare / Clap on 4, 12
    if (channels[1]) { if (o + 4 < total) channels[1].steps[o + 4] = true; if (o + 12 < total) channels[1].steps[o + 12] = true; }
    // Hi-Hats every 2 steps
    if (channels[2]) {
      for (let s = 0; s < 16; s += 2) {
        if (o + s < total) channels[2].steps[o + s] = true;
      }
    }
  }
  buildDrumUI();
});

/* =============================================================
   10. PIANO ROLL UI BUILDER & SOUND CUSTOMIZER
   ============================================================= */
const prKeys     = document.getElementById('pr-keys');
const prKeysWrap = document.getElementById('pr-keys-wrap');
const prGrid     = document.getElementById('pr-grid');
const prTl       = document.getElementById('pr-tl');
const prGs       = document.getElementById('pr-gs');
const prOuter    = document.getElementById('pr-outer');

let isResizing = false;
let isDraggingNote = false;

// 1. Build Piano Roll Keys (Left Column)
function buildPianoRollKeys() {
  prKeys.innerHTML = '';
  ALL_NOTES.forEach((noteObj, idx) => {
    const key = document.createElement('div');
    key.className = 'key ' + (noteObj.isBlack ? 'bk' : 'wk');
    key.id = `pr-key-${noteObj.full}`;
    key.dataset.note = noteObj.full;
    key.dataset.idx = idx;
    key.textContent = noteObj.full;
    key.addEventListener('mousedown', () => {
      initAC();
      highlightKey(noteObj.full);
      playPianoNoteSound(noteObj.full, 0.5);
    });
    prKeys.appendChild(key);
  });
}
buildPianoRollKeys();

function highlightKey(fullNote) {
  const k = document.getElementById(`pr-key-${fullNote}`);
  if (k) {
    k.classList.add('active');
    setTimeout(() => k.classList.remove('active'), 220);
  }
}

// 2. Build Timeline Header
function buildPianoRollTimeline() {
  prTl.innerHTML = '';
  for (let bar = 1; bar <= barsCount; bar++) {
    for (let beat = 1; beat <= 4; beat++) {
      const el = document.createElement('div');
      el.className = beat === 1 ? 'pr-tl-bar' : 'pr-tl-beat';
      el.textContent = beat === 1 ? `Такт ${bar}` : `${bar}.${beat}`;
      el.style.width = (cellWidth * 4) + 'px';
      prTl.appendChild(el);
    }
  }
}

// 3. Build Piano Roll Grid Matrix
function buildPianoRollGrid() {
  prGrid.innerHTML = '';
  const total = getStepsCount();

  ALL_NOTES.forEach((noteObj, rowIdx) => {
    const row = document.createElement('div');
    row.className = 'pr-row' + (noteObj.isBlack ? ' bk-row' : '');
    row.dataset.note = noteObj.full;
    row.dataset.rowIdx = rowIdx;

    for (let c = 0; c < total; c++) {
      const cell = document.createElement('div');
      let classes = 'pr-cell';
      if (c % 16 === 0) classes += ' bar';
      else if (c % 4 === 0) classes += ' beat';

      cell.className = classes;
      cell.style.width = cellWidth + 'px';
      cell.dataset.step = c;

      cell.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return; // left click only
        if (isResizing || isDraggingNote) return;
        initAC();

        // Check if note exists at this step
        const existing = PR_NOTES.find(n => n.fullNote === noteObj.full && c >= n.step && c < n.step + n.duration);
        if (existing) return;

        const snap = parseFloat(document.getElementById('pr-grid-snap')?.value || 1);
        const newNote = { fullNote: noteObj.full, step: c, duration: snap };
        PR_NOTES.push(newNote);
        renderPRRow(row, noteObj.full);
        highlightKey(noteObj.full);
        playPianoNoteSound(noteObj.full, snap);

        // Click-and-drag creation to set note length directly
        const startX = e.clientX;
        const onDragCreate = (moveEv) => {
          const diffPx = moveEv.clientX - startX;
          if (diffPx > 10) {
            const addSteps = Math.round((diffPx / cellWidth) / snap) * snap;
            newNote.duration = Math.max(snap, Math.min(total - c, snap + addSteps));
            const noteEl = row.querySelector(`.pr-note[data-step="${c}"]`);
            if (noteEl) noteEl.style.width = Math.max(8, newNote.duration * cellWidth - 3) + 'px';
          }
        };
        const onUpCreate = () => {
          document.removeEventListener('mousemove', onDragCreate);
          document.removeEventListener('mouseup', onUpCreate);
          renderPRRow(row, noteObj.full);
        };
        document.addEventListener('mousemove', onDragCreate);
        document.addEventListener('mouseup', onUpCreate);
      });

      row.appendChild(cell);
    }
    prGrid.appendChild(row);
    renderPRRow(row, noteObj.full);
  });
}

// Render Notes inside row
function renderPRRow(row, fullNote) {
  row.querySelectorAll('.pr-note').forEach(e => e.remove());
  const total = getStepsCount();

  PR_NOTES.filter(n => n.fullNote === fullNote).forEach(n => {
    if (n.step >= total) return;

    const el = document.createElement('div');
    el.className = 'pr-note';
    el.dataset.step = n.step;
    el.dataset.note = n.fullNote;
    el.style.opacity = String(.35 + .65 * (n.velocity ?? 1));
    el.addEventListener('click', () => window.WaveStudio?.selectNote(n));
    el.style.left  = (n.step * cellWidth) + 'px';
    el.style.width = Math.max(8, n.duration * cellWidth - 3) + 'px';

    const textSpan = document.createElement('span');
    textSpan.className = 'pr-note-text';
    textSpan.textContent = n.fullNote;
    el.appendChild(textSpan);

    // Left handle (resizes start of note)
    const rhLeft = document.createElement('div');
    rhLeft.className = 'rh-left';
    rhLeft.title = 'Тяните влево/вправо, чтобы изменить начало ноты';
    rhLeft.addEventListener('mousedown', ev => {
      ev.stopPropagation();
      ev.preventDefault();
      isResizing = true;
      const startX = ev.clientX;
      const origStep = n.step;
      const origDur = n.duration;
      const origEnd = origStep + origDur;
      const snap = parseFloat(document.getElementById('pr-grid-snap')?.value || 1);

      const mm = ev2 => {
        const diffSteps = (ev2.clientX - startX) / cellWidth;
        let newStep = Math.round((origStep + diffSteps) / snap) * snap;
        newStep = Math.max(0, Math.min(origEnd - snap, newStep));
        n.step = newStep;
        n.duration = origEnd - newStep;
        el.style.left = (n.step * cellWidth) + 'px';
        el.style.width = Math.max(8, n.duration * cellWidth - 3) + 'px';
      };
      const mu = () => {
        document.removeEventListener('mousemove', mm);
        document.removeEventListener('mouseup', mu);
        setTimeout(() => { isResizing = false; }, 100);
        renderPRRow(row, fullNote);
      };
      document.addEventListener('mousemove', mm);
      document.addEventListener('mouseup', mu);
    });
    el.appendChild(rhLeft);

    // Right handle (resizes length of note)
    const rhRight = document.createElement('div');
    rhRight.className = 'rh-right';
    rhRight.title = 'Тяните, чтобы уменьшить или увеличить ноту';
    rhRight.addEventListener('mousedown', ev => {
      ev.stopPropagation();
      ev.preventDefault();
      isResizing = true;
      const startX = ev.clientX;
      const origDur = n.duration;
      const snap = parseFloat(document.getElementById('pr-grid-snap')?.value || 1);

      const mm = ev2 => {
        const diffSteps = (ev2.clientX - startX) / cellWidth;
        let newDur = Math.round((origDur + diffSteps) / snap) * snap;
        newDur = Math.max(snap, Math.min(total - n.step, newDur));
        n.duration = newDur;
        el.style.width = Math.max(8, n.duration * cellWidth - 3) + 'px';
      };
      const mu = () => {
        document.removeEventListener('mousemove', mm);
        document.removeEventListener('mouseup', mu);
        setTimeout(() => { isResizing = false; }, 100);
        renderPRRow(row, fullNote);
      };
      document.addEventListener('mousemove', mm);
      document.addEventListener('mouseup', mu);
    });
    el.appendChild(rhRight);

    // Drag move note
    let dragStartX = 0, dragStartY = 0, origStep = n.step, hasMoved = false;
    el.addEventListener('mousedown', ev => {
      if (ev.target.classList.contains('rh-left') || ev.target.classList.contains('rh-right')) return;
      if (ev.button !== 0) return; // left click only
      ev.stopPropagation();
      dragStartX = ev.clientX;
      dragStartY = ev.clientY;
      origStep = n.step;
      hasMoved = false;
      const snap = parseFloat(document.getElementById('pr-grid-snap')?.value || 1);

      const onDrag = moveEv => {
        const dx = moveEv.clientX - dragStartX;
        const dy = moveEv.clientY - dragStartY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          hasMoved = true;
          isDraggingNote = true;
          el.classList.add('is-dragging');
        }
        if (!hasMoved) return;

        const diffSteps = dx / cellWidth;
        let newStep = Math.round((origStep + diffSteps) / snap) * snap;
        newStep = Math.max(0, Math.min(total - n.duration, newStep));
        n.step = newStep;
        el.style.left = (n.step * cellWidth) + 'px';
      };

      const onDragEnd = () => {
        document.removeEventListener('mousemove', onDrag);
        document.removeEventListener('mouseup', onDragEnd);
        el.classList.remove('is-dragging');
        setTimeout(() => { isDraggingNote = false; }, 100);
        if (hasMoved) {
          renderPRRow(row, fullNote);
        }
      };

      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', onDragEnd);
    });

    // Select with a click; right-click deletes. The legacy fallback keeps its toggle.
    el.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const idx = PR_NOTES.indexOf(n);
      if (idx > -1) PR_NOTES.splice(idx, 1);
      el.remove();
      window.WaveStudio?.changed();
    });

    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (isResizing || isDraggingNote || hasMoved) return;
      if (window.WaveStudio) return;
      const idx = PR_NOTES.indexOf(n);
      if (idx > -1) PR_NOTES.splice(idx, 1);
      el.remove();
    });

    row.appendChild(el);
  });
}

// 4. Synchronize scrolling between keys and grid
prGs.addEventListener('scroll', () => {
  prTl.style.marginLeft = -prGs.scrollLeft + 'px';
  prKeys.scrollTop = prGs.scrollTop;
});

// Wheel on keys-wrap forwards scroll to grid-scroll
if (prKeysWrap) {
  prKeysWrap.addEventListener('wheel', e => {
    prGs.scrollTop += e.deltaY;
  }, { passive: true });
}

// 5. Zoom X (Step Width) Logic
function setCellWidth(w) {
  cellWidth = Math.max(20, Math.min(120, w));
  prOuter.style.setProperty('--pr-cell-w', cellWidth + 'px');

  // Update slider & label
  const slider = document.getElementById('pr-zoom-slider');
  const label = document.getElementById('pr-zoom-label');
  if (slider) slider.value = cellWidth;
  if (label) label.textContent = Math.round((cellWidth / 54) * 100) + '%';

  // Re-render timeline & grid
  buildPianoRollTimeline();
  buildPianoRollGrid();

  // Keep playhead aligned
  if (playing) {
    const el = getElapsed();
    const ls = loopSec();
    drawPlayheads((el % ls) / ls);
  }
}

// Zoom Y (Row Height) Logic
function setCellHeight(h) {
  cellHeight = Math.max(16, Math.min(36, h));
  prOuter.style.setProperty('--pr-row-h', cellHeight + 'px');
  document.querySelectorAll('.pr-row-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.h, 10) === cellHeight);
  });
}

// Setup Zoom Listeners
document.getElementById('pr-zoom-slider')?.addEventListener('input', e => {
  setCellWidth(parseInt(e.target.value, 10));
});
document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
  setCellWidth(Math.round(cellWidth * 1.2));
});
document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
  setCellWidth(Math.round(cellWidth * 0.8));
});
document.getElementById('btn-zoom-reset')?.addEventListener('click', () => {
  setCellWidth(54);
});

// Live EQ input controls for Drum Bus & Piano Bus with dB feedback
const bindEQGroup = (prefix, isDrum) => {
  ['l', 'm', 'h'].forEach(band => {
    const input = document.getElementById(`${prefix}-eq-${band}`);
    const valEl = document.getElementById(`${prefix}-eq-${band}-val`);
    if (!input) return;
    input.addEventListener('input', e => {
      initAC();
      const val = parseFloat(e.target.value);
      if (valEl) valEl.textContent = (val > 0 ? '+' : '') + val + 'dB';
      const node = isDrum
        ? (band === 'l' ? drumEQ_L : (band === 'm' ? drumEQ_M : drumEQ_H))
        : (band === 'l' ? pianoEQ_L : (band === 'm' ? pianoEQ_M : pianoEQ_H));
      if (node) node.gain.value = val;
      // Sync with mixer mini-EQ if present
      const miniEl = document.getElementById(`m-${isDrum ? 'drum' : 'piano'}-eq-${band}`);
      if (miniEl) miniEl.value = val;
      if ((isDrum && activeEQSource === 'drums') || (!isDrum && activeEQSource === 'piano')) {
        updateEQDisplayValues();
      }
    });
  });
};
bindEQGroup('drum', true);
bindEQGroup('piano', false);

document.getElementById('btn-reset-drum-eq')?.addEventListener('click', () => {
  ['l', 'm', 'h'].forEach(b => {
    const el = document.getElementById(`drum-eq-${b}`);
    if (el) { el.value = 0; el.dispatchEvent(new Event('input')); }
  });
});
document.getElementById('btn-reset-piano-eq')?.addEventListener('click', () => {
  ['l', 'm', 'h'].forEach(b => {
    const el = document.getElementById(`piano-eq-${b}`);
    if (el) { el.value = 0; el.dispatchEvent(new Event('input')); }
  });
});

// Row height buttons
document.querySelectorAll('.pr-row-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    setCellHeight(parseInt(btn.dataset.h, 10));
  });
});

// Ctrl + Wheel over Pianoroll Grid for instant horizontal zoom
prGs.addEventListener('wheel', e => {
  if (e.ctrlKey) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setCellWidth(Math.round(cellWidth * factor));
  }
}, { passive: false });

// Auto-scroll piano roll to C4 octave on start so user doesn't start in outer space
function scrollPianoRollToCenter() {
  const c4Index = ALL_NOTES.findIndex(n => n.full === 'C4');
  if (c4Index > -1 && prGs) {
    prGs.scrollTop = Math.max(0, c4Index * cellHeight - 120);
  }
}
setTimeout(scrollPianoRollToCenter, 100);

// Clear Piano Notes
document.getElementById('btn-clear-piano').addEventListener('click', () => {
  PR_NOTES.length = 0;
  document.querySelectorAll('.pr-note').forEach(n => n.remove());
});

/* ─── CUSTOM SOUND UPLOAD FOR PIANO ROLL ─── */
const prSoundUpload = document.getElementById('pr-sound-upload');
const prPresetSelect = document.getElementById('pr-preset-select');
const prSampleBadge = document.getElementById('pr-sample-badge');
const prSampleNameEl = document.getElementById('pr-sample-name');
const prSampleClear = document.getElementById('pr-sample-clear');
const optCustom = document.getElementById('opt-custom-sample');

async function loadSampleToPianoRoll(file, buffer = null, name = '') {
  try {
    initAC();
    let buf = buffer ? normalizeBuffer(buffer) : null;
    if (!buf && file) {
      const ab = await file.arrayBuffer();
      buf = normalizeBuffer(await AC.decodeAudioData(ab));
      name = file.name.replace(/\.[^.]+$/, '');
    }
    if (!buf) return;

    prCustomSampleBuf = buf;
    prCustomSampleName = name || 'Свой сэмпл';
    prPresetType = 'custom';

    // Update UI badge & select
    optCustom.disabled = false;
    optCustom.textContent = prCustomSampleName;
    prPresetSelect.value = 'custom';

    prSampleNameEl.textContent = prCustomSampleName;
    prSampleBadge.style.display = 'inline-flex';

    // Play test note C4
    playPianoNoteSound('C4', 0.5);
  } catch (err) {
    console.error('Ошибка загрузки сэмпла в пианоролл:', err);
    alert('Не удалось загрузить аудиофайл. Поддерживаются форматы WAV, MP3, OGG.');
  }
}

prSoundUpload.addEventListener('change', e => {
  const file = e.target.files[0];
  if (file) loadSampleToPianoRoll(file);
  e.target.value = '';
});

prPresetSelect.addEventListener('change', e => {
  prPresetType = e.target.value;
  if (prPresetType !== 'custom') {
    playPianoNoteSound('C4', 0.4);
  }
});

prSampleClear.addEventListener('click', () => {
  prCustomSampleBuf = null;
  prPresetType = 'synth_pluck';
  prPresetSelect.value = 'synth_pluck';
  optCustom.disabled = true;
  optCustom.textContent = 'Загруженный сэмпл';
  prSampleBadge.style.display = 'none';
  playPianoNoteSound('C4', 0.4);
});

// Allow dropping audio files or sample items onto Piano Roll
if (prOuter) {
  prOuter.addEventListener('dragover', e => { e.preventDefault(); prOuter.classList.add('drop-hl'); });
  prOuter.addEventListener('dragleave', () => prOuter.classList.remove('drop-hl'));
  prOuter.addEventListener('drop', async e => {
    e.preventDefault();
    prOuter.classList.remove('drop-hl');

    // Case 1: Drop from computer file
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('audio/') || file.name.match(/\.(wav|mp3|ogg|flac|m4a|aif|aiff)$/i)) {
        await loadSampleToPianoRoll(file);
      }
      return;
    }

    // Case 2: Drop from server Drum Kit
    const type = e.dataTransfer.getData('type');
    const uid  = e.dataTransfer.getData('uid');
    const sampleUrl = e.dataTransfer.getData('sampleUrl');
    const sampleName = e.dataTransfer.getData('sampleName');

    if (type === 'server-sample' && sampleUrl) {
      try {
        const buf = await getSampleBuffer(sampleUrl);
        if (buf) loadSampleToPianoRoll(null, buf, sampleName);
      } catch (err) {
        console.error('Ошибка загрузки сэмпла в пианоролл:', err);
      }
      return;
    }

    // Case 3: Drop from browser user samples
    if (type === 'user' && uid) {
      const s = userSamples.find(x => x.uid === uid);
      if (s) {
        loadSampleToPianoRoll(null, s.buf, s.name);
      }
    }
  });
}

/* =============================================================
   11. SAMPLE BROWSER — DRUM KIT, STOCK SYNTHS & USER SAMPLES
   ============================================================= */
// Buffer Cache & Preview Engine
const sampleBufferCache = new Map();
async function getSampleBuffer(url) {
  if (sampleBufferCache.has(url)) return sampleBufferCache.get(url);
  initAC();

  let resp = null;
  // 1. Попытка загрузить по прямому URL
  try {
    resp = await fetch(url);
  } catch(e) {}

  // 2. Если сервер не нашёл или выбросил ошибку — пробуем декодированный путь (на некоторых хостингах)
  if (!resp || !resp.ok) {
    try {
      const decoded = decodeURI(url);
      if (decoded !== url) {
        const r2 = await fetch(decoded);
        if (r2.ok) resp = r2;
      }
    } catch(e) {}
  }

  // 3. Если путь относительный без ./, пробуем с явным префиксом ./
  if (!resp || !resp.ok) {
    if (!url.startsWith('http') && !url.startsWith('/')) {
      try {
        const r3 = await fetch('./' + url);
        if (r3.ok) resp = r3;
      } catch(e) {}
    }
  }

  if (!resp || !resp.ok) {
    throw new Error('HTTP ' + (resp ? resp.status : 'NETWORK_ERR') + ' loading sample ' + url);
  }

  const ab = await resp.arrayBuffer();
  const buf = normalizeBuffer(await AC.decodeAudioData(ab));
  sampleBufferCache.set(url, buf);
  return buf;
}

let activePreviewNode = null;
async function previewSample(url, itemEl = null) {
  try {
    initAC();
    if (activePreviewNode) {
      try { activePreviewNode.stop(); } catch(e){}
      activePreviewNode = null;
    }
    document.querySelectorAll('.kit-file-item.playing').forEach(el => el.classList.remove('playing'));
    if (itemEl) itemEl.classList.add('playing');

    const buf = await getSampleBuffer(url);
    if (!buf) return;

    const src = AC.createBufferSource();
    src.buffer = buf;
    src.connect(masterGain);
    src.start(AC.currentTime);
    activePreviewNode = src;
    activeNodes.add(src);
    src.onended = () => {
      activeNodes.delete(src);
      if (activePreviewNode === src) activePreviewNode = null;
      if (itemEl) itemEl.classList.remove('playing');
    };
  } catch(err) {
    console.error('Ошибка воспроизведения сэмпла:', err);
    if (itemEl) itemEl.classList.remove('playing');
  }
}

// 11.1 DRUM KIT FROM SERVER (samples/)
const openFolderSet = new Set();
let currentUploadFolder = '';
const kitFolderInput = document.getElementById('kit-folder-input');

async function loadServerSamples() {
  const kitList = document.getElementById('kit-list');
  if (!kitList) return;

  try {
    let folders = null;

    // Загружаем статический манифест samples.json напрямую (без лишнего 404-запроса к /api/samples)
    const manifestCandidates = [
      'samples.json',
      './samples.json',
      'samples/samples.json',
      './samples/samples.json'
    ];
    for (const manifestPath of manifestCandidates) {
      try {
        const sResp = await fetch(manifestPath, { cache: 'no-cache' });
        if (sResp.ok) {
          const data = await sResp.json();
          if (Array.isArray(data) && data.length > 0) {
            folders = data;
            break;
          }
        }
      } catch(err) {}
    }

    kitList.innerHTML = '';
    if (!folders || folders.length === 0) {
      kitList.innerHTML = `
        <div class="kit-empty-box">
          <div>Папки сэмплов не найдены.</div>
          <div style="font-size:0.62rem; color:var(--text-muted); margin-top:4px;">
            Создайте папку <code>samples/</code> в корне проекта или сгенерируйте <code>samples.json</code>.
          </div>
        </div>`;
      return;
    }

    folders.forEach(fd => {
      const folderEl = document.createElement('div');
      folderEl.className = 'kit-folder';

      const isOpen = openFolderSet.has(fd.folder);
      const count = fd.files ? fd.files.length : 0;

      // Header
      const header = document.createElement('div');
      header.className = 'kit-folder-header' + (isOpen ? ' open' : '');
      header.innerHTML = `
        <span class="kit-chevron"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
        <span class="kit-f-icon"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg></span>
        <span class="kit-folder-name"></span>
        <span class="kit-folder-badge ${count > 0 ? 'has-items' : ''}">${count}</span>
      `;
      const folderNameEl = header.querySelector('.kit-folder-name');
      folderNameEl.textContent = fd.folder;
      folderNameEl.title = fd.folder;

      // Body
      const body = document.createElement('div');
      body.className = 'kit-folder-body' + (isOpen ? ' open' : '');

      if (count > 0) {
        fd.files.forEach(f => {
          const item = document.createElement('div');
          item.className = 'kit-file-item';
          item.draggable = true;
          const cleanName = f.name.replace(/\.[^.]+$/, '');
          item.innerHTML = `
            <span class="kit-file-icon"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></span>
            <span class="kit-file-name"></span>
            <span class="kit-file-play" title="Прослушать"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg></span>
          `;
          const fileNameEl = item.querySelector('.kit-file-name');
          fileNameEl.textContent = cleanName;
          fileNameEl.title = f.name;

          // Preview
          item.addEventListener('click', () => {
            previewSample(f.url, item);
          });

          // Drag to drum channel or piano roll
          item.addEventListener('dragstart', e => {
            e.dataTransfer.setData('type', 'server-sample');
            e.dataTransfer.setData('sampleUrl', f.url);
            e.dataTransfer.setData('sampleName', cleanName);
          });

          body.appendChild(item);
        });
      } else {
        const empty = document.createElement('div');
        empty.className = 'kit-empty-box';
        empty.innerHTML = `
          <div>Папка пуста</div>
          <div style="font-size:0.62rem; color:var(--text-muted); margin-top:2px;">
            Скопируйте файлы в папку <code>samples/${fd.folder}</code> на диске
          </div>
          <button class="kit-upload-btn" type="button">+ Загрузить сюда</button>
        `;
        empty.querySelector('.kit-upload-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          currentUploadFolder = fd.folder;
          if (kitFolderInput) kitFolderInput.click();
        });
        body.appendChild(empty);
      }

      // Toggle accordion
      header.addEventListener('click', () => {
        const willOpen = !header.classList.contains('open');
        header.classList.toggle('open', willOpen);
        body.classList.toggle('open', willOpen);
        if (willOpen) openFolderSet.add(fd.folder);
        else openFolderSet.delete(fd.folder);
      });

      // Drag & drop files from OS directly into this folder
      header.addEventListener('dragover', e => {
        e.preventDefault();
        header.classList.add('drag-over');
      });
      header.addEventListener('dragleave', () => header.classList.remove('drag-over'));
      header.addEventListener('drop', async e => {
        e.preventDefault();
        header.classList.remove('drag-over');
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          await uploadFilesToFolder(Array.from(e.dataTransfer.files), fd.folder);
          openFolderSet.add(fd.folder);
          await loadServerSamples();
        }
      });

      folderEl.appendChild(header);
      folderEl.appendChild(body);
      kitList.appendChild(folderEl);
    });
  } catch(err) {
    console.error('Ошибка загрузки сэмплов с сервера:', err);
    kitList.innerHTML = `
      <div class="kit-empty-box">
        <div>Не удалось подключиться к серверу сэмплов.</div>
        <button class="kit-upload-btn" onclick="loadServerSamples()">Повторить</button>
      </div>`;
  }
}

async function uploadFilesToFolder(files, folder) {
  let uploadedCount = 0;
  for (const file of files) {
    if (!file.name.match(/\.(wav|mp3|ogg|flac|m4a|aif|aiff)$/i)) continue;
    try {
      const resp = await fetch(`/api/upload-sample?folder=${encodeURIComponent(folder)}&file=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        body: file
      });
      if (resp && resp.ok) uploadedCount++;
    } catch(err) {
      console.warn('Ошибка загрузки файла на сервер:', file.name, err);
    }
  }
  if (uploadedCount === 0 && files.length > 0) {
    alert('На статическом хостинге прямая запись в папки сервера недоступна. Пожалуйста, перейдите на вкладку «Мои звуки» — туда можно перетащить любые свои сэмплы и сразу использовать их в треке!');
  }
}

if (kitFolderInput) {
  kitFolderInput.addEventListener('change', async e => {
    const files = Array.from(e.target.files);
    if (files.length > 0 && currentUploadFolder) {
      await uploadFilesToFolder(files, currentUploadFolder);
      openFolderSet.add(currentUploadFolder);
      await loadServerSamples();
    }
    e.target.value = '';
  });
}

const btnReload = document.getElementById('btn-reload-samples');
if (btnReload) {
  btnReload.addEventListener('click', async () => {
    btnReload.style.transform = 'rotate(360deg)';
    await loadServerSamples();
    setTimeout(() => { btnReload.style.transform = ''; }, 350);
  });
}

// 11.2 STOCK SYNTH PRESETS
const STOCK = [
  { name: 'WM 808 Deep Sub', fn: () => { initAC(); synthBass808(AC.currentTime, {volume:0.85,pitch:0,pan:0,cutItself:false,lastSrc:null}); } },
  { name: 'WM Punch Kick',   fn: () => { initAC(); synthKick(AC.currentTime, 0.9, 0); } },
  { name: 'WM Tight Kick',   fn: () => { initAC(); synthKick(AC.currentTime, 0.75, 4); } },
  { name: 'WM Studio Snare', fn: () => { initAC(); synthSnare(AC.currentTime, 0.85); } },
  { name: 'WM Trap Snare',   fn: () => { initAC(); synthSnare(AC.currentTime, 0.65); } },
  { name: 'WM Clean Hat',    fn: () => { initAC(); synthHihat(AC.currentTime, false, 0.45); } },
  { name: 'WM Open Hat',     fn: () => { initAC(); synthHihat(AC.currentTime, true, 0.45); } },
  { name: 'WM Clap Studio',  fn: () => { initAC(); synthSnare(AC.currentTime, 0.5); } },
];

const brStock = document.getElementById('br-stock');
STOCK.forEach((s, idx) => {
  const el = document.createElement('div');
  el.className = 's-item';
  el.draggable = true;
  el.textContent = s.name;
  el.addEventListener('click', s.fn);
  el.addEventListener('dragstart', e => {
    e.dataTransfer.setData('stockIdx', idx);
    e.dataTransfer.setData('type', 'stock');
  });
  brStock.appendChild(el);
});

// 11.3 USER SAMPLES
const userSamples = [];
let _uid = 0;

function renderUserList() {
  const list = document.getElementById('user-list');
  list.innerHTML = '';
  userSamples.forEach(s => {
    const el = document.createElement('div');
    el.className = 's-item';
    el.draggable = true;
    el.innerHTML = `<span class="s-name"></span> <span class="s-del" title="Удалить"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></span>`;
    el.querySelector('.s-name').textContent = s.name;
    
    el.addEventListener('dragstart', e => {
      e.dataTransfer.setData('uid', s.uid);
      e.dataTransfer.setData('type', 'user');
    });
    el.querySelector('.s-del').addEventListener('click', ev => {
      ev.stopPropagation();
      userSamples.splice(userSamples.indexOf(s), 1);
      renderUserList();
    });
    el.addEventListener('click', ev => {
      if (ev.target.classList.contains('s-del')) return;
      initAC();
      const src = AC.createBufferSource();
      src.buffer = s.buf;
      src.connect(masterGain);
      src.start(AC.currentTime);
      activeNodes.add(src);
      src.onended = () => activeNodes.delete(src);
    });
    list.appendChild(el);
  });
}

document.getElementById('file-in').addEventListener('change', async e => {
  const files = Array.from(e.target.files);
  for (const f of files) {
    try {
      initAC();
      const ab = await f.arrayBuffer();
      const buf = normalizeBuffer(await AC.decodeAudioData(ab));
      userSamples.push({ uid: String(++_uid), name: f.name.replace(/\.[^.]+$/, ''), buf });
    } catch(err) { console.warn('Decode error:', f.name, err); }
  }
  renderUserList();
  document.querySelectorAll('.br-tab').forEach(t => t.classList.toggle('active', t.dataset.p === 'br-user'));
  document.querySelectorAll('.br-panel').forEach(p => p.classList.toggle('active', p.id === 'br-user'));
  e.target.value = '';
});

// 11.4 DRUM CHANNEL DRAG & DROP & TRACK CREATION HANDLERS
async function createDrumTrackFromData(dataTransfer) {
  initAC();
  const total = getStepsCount();
  const newId = channels.length > 0 ? Math.max(...channels.map(c => c.id || 0)) + 1 : 0;
  const newCh = {
    id: newId,
    name: 'New Track',
    synthType: 'custom',
    volume: 0.78,
    pitch: 0,
    pan: 0,
    cutItself: false,
    lastSrc: null,
    steps: new Array(total).fill(false),
    sampleBuf: null,
    sampleUrl: null
  };

  // Case 1: Audio file dropped from OS (desktop/explorer)
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    const file = dataTransfer.files[0];
    if (file.type.startsWith('audio/') || file.name.match(/\.(wav|mp3|ogg|flac|m4a|aif|aiff)$/i)) {
      try {
        const ab = await file.arrayBuffer();
        const buf = normalizeBuffer(await AC.decodeAudioData(ab));
        newCh.sampleBuf = buf;
        newCh.name = file.name.replace(/\.[^.]+$/, '');
        channels.push(newCh);
        buildDrumUI();
        triggerCh(newCh, AC.currentTime);
        scrollDrumToBottom();
      } catch(err) {
        console.error('Ошибка загрузки аудиофайла:', err);
      }
    }
    return;
  }

  const type = dataTransfer.getData('type');
  const uid = dataTransfer.getData('uid');
  const sidx = dataTransfer.getData('stockIdx');
  const sampleUrl = dataTransfer.getData('sampleUrl');
  const sampleName = dataTransfer.getData('sampleName');

  // Case 2: Server sample from Drum Kit
  if (type === 'server-sample' && sampleUrl) {
    try {
      const buf = await getSampleBuffer(sampleUrl);
      if (buf) {
        newCh.sampleBuf = buf;
        newCh.sampleUrl = sampleUrl;
        newCh.name = sampleName || 'Sample Track';
        channels.push(newCh);
        buildDrumUI();
        triggerCh(newCh, AC.currentTime);
        scrollDrumToBottom();
      }
    } catch(err) {
      console.error('Ошибка загрузки сэмпла:', err);
    }
    return;
  }

  // Case 3: User sample
  if (type === 'user' && uid) {
    const s = userSamples.find(x => x.uid === uid);
    if (s && s.buf) {
      newCh.sampleBuf = s.buf;
      newCh.name = s.name;
      channels.push(newCh);
      buildDrumUI();
      triggerCh(newCh, AC.currentTime);
      scrollDrumToBottom();
    }
    return;
  }

  // Case 4: Stock synth
  if (type === 'stock' && sidx !== '') {
    const stockSynths = ['bass808','kick','kick','snare','snare','hihat','openhat','snare'];
    newCh.synthType = stockSynths[parseInt(sidx, 10)] || 'kick';
    newCh.name = STOCK[parseInt(sidx, 10)] ? STOCK[parseInt(sidx, 10)].name : 'Synth';
    channels.push(newCh);
    buildDrumUI();
    triggerCh(newCh, AC.currentTime);
    scrollDrumToBottom();
    return;
  }
}

function scrollDrumToBottom() {
  const wrap = document.getElementById('drum-wrap');
  if (wrap) setTimeout(() => { wrap.scrollTop = wrap.scrollHeight; }, 60);
}

// 1. Hook up bottom button dropzone
const drumAddTrack = document.getElementById('drum-add-track');
const trackFileInput = document.getElementById('track-file-input');

if (drumAddTrack) {
  drumAddTrack.addEventListener('dragover', e => { e.preventDefault(); drumAddTrack.classList.add('drop-hl'); });
  drumAddTrack.addEventListener('dragleave', () => drumAddTrack.classList.remove('drop-hl'));
  drumAddTrack.addEventListener('drop', async e => {
    e.preventDefault();
    drumAddTrack.classList.remove('drop-hl');
    await createDrumTrackFromData(e.dataTransfer);
  });
  drumAddTrack.addEventListener('click', () => {
    if (trackFileInput) trackFileInput.click();
  });
}

// 2. Allow clicking button to pick files from PC
if (trackFileInput) {
  trackFileInput.addEventListener('change', async e => {
    const files = Array.from(e.target.files);
    for (const f of files) {
      try {
        initAC();
        const ab = await f.arrayBuffer();
        const buf = normalizeBuffer(await AC.decodeAudioData(ab));
        const newId = channels.length > 0 ? Math.max(...channels.map(c => c.id || 0)) + 1 : 0;
        const newCh = {
          id: newId,
          name: f.name.replace(/\.[^.]+$/, ''),
          synthType: 'custom',
          volume: 0.78,
          pitch: 0,
          pan: 0,
          cutItself: false,
          lastSrc: null,
          steps: new Array(getStepsCount()).fill(false),
          sampleBuf: buf,
          sampleUrl: null
        };
        channels.push(newCh);
      } catch(err) { console.error(err); }
    }
    buildDrumUI();
    scrollDrumToBottom();
    e.target.value = '';
  });
}

// 3. Drop directly onto drum-wrap to create a track if not dropped on a channel
const drumWrapEl = document.getElementById('drum-wrap');
if (drumWrapEl) {
  drumWrapEl.addEventListener('dragover', e => {
    e.preventDefault();
  });
  drumWrapEl.addEventListener('drop', async e => {
    if (e.target.closest('.drum-row')) return; // handled by channel replace
    e.preventDefault();
    await createDrumTrackFromData(e.dataTransfer);
  });
}

function makeDrumDrop(el, ch, infoEl) {
  el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drop-hl'); });
  el.addEventListener('dragleave', () => el.classList.remove('drop-hl'));
  el.addEventListener('drop', async e => {
    e.preventDefault();
    e.stopPropagation();
    el.classList.remove('drop-hl');

    // Case 1: Drop audio file from OS Explorer
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('audio/') || file.name.match(/\.(wav|mp3|ogg|flac|m4a|aif|aiff)$/i)) {
        try {
          initAC();
          const ab = await file.arrayBuffer();
          const buf = normalizeBuffer(await AC.decodeAudioData(ab));
          const name = file.name.replace(/\.[^.]+$/, '');
          ch.sampleBuf = buf;
          ch.sampleUrl = null;
          ch.name = name;
          if (infoEl) infoEl.querySelector('.ch-name').textContent = name;
          playSampleBuf(buf, ch, AC.currentTime);
        } catch(err) { console.error('Ошибка декодирования аудио:', err); }
      }
      return;
    }

    const type = e.dataTransfer.getData('type');
    const uid  = e.dataTransfer.getData('uid');
    const sidx = e.dataTransfer.getData('stockIdx');
    const sampleUrl = e.dataTransfer.getData('sampleUrl');
    const sampleName = e.dataTransfer.getData('sampleName');

    // Case 2: Drop from Drum Kit server browser
    if (type === 'server-sample' && sampleUrl) {
      try {
        const buf = await getSampleBuffer(sampleUrl);
        if (buf) {
          ch.sampleBuf = buf;
          ch.sampleUrl = sampleUrl;
          ch.name = sampleName || ch.name;
          if (infoEl) infoEl.querySelector('.ch-name').textContent = ch.name;
          playSampleBuf(buf, ch, AC.currentTime);
        }
      } catch(err) { console.error('Ошибка загрузки сэмпла на дорожку:', err); }
      return;
    }

    // Case 3: Drop from user samples
    if (type === 'user' && uid) {
      const s = userSamples.find(x => x.uid === uid);
      if (s) {
        ch.sampleBuf = s.buf;
        ch.sampleUrl = null;
        ch.name = s.name;
        if (infoEl) infoEl.querySelector('.ch-name').textContent = s.name;
        playSampleBuf(s.buf, ch, AC.currentTime);
      }
      return;
    }

    // Case 4: Drop from Stock Synth
    if (type === 'stock' && sidx !== '') {
      ch.sampleBuf = null;
      ch.sampleUrl = null;
      const stockSynths = ['bass808','kick','kick','snare','snare','hihat','openhat','snare'];
      ch.synthType = stockSynths[parseInt(sidx, 10)] || 'kick';
      ch.name = STOCK[parseInt(sidx, 10)].name;
      if (infoEl) infoEl.querySelector('.ch-name').textContent = ch.name;
      triggerCh(ch, AC.currentTime);
      return;
    }
  });
}

/* =============================================================
   12. CHANNEL POPUP (VOLUME, PITCH, PAN, CUT ITSELF)
   ============================================================= */
let activeChId = null;
function openChanPopup(id, anchor) {
  activeChId = id;
  const ch = channels.find(c => c.id === id) || channels[id];
  if (!ch) return;
  document.getElementById('cp-title').textContent = ch.name;
  document.getElementById('cp-pitch').value = ch.pitch;
  document.getElementById('cp-pv').textContent = ch.pitch + 'st';
  document.getElementById('cp-pan').value = ch.pan;
  document.getElementById('cp-panv').textContent = ch.pan === 0 ? 'C' : (ch.pan < 0 ? ch.pan + 'L' : ch.pan + 'R');
  document.getElementById('cp-cut').checked = ch.cutItself;
  document.getElementById('cp-vol').value = ch.volume;
  document.getElementById('cp-vv').textContent = Math.round(ch.volume * 100) + '%';

  const pop = document.getElementById('ch-popup');
  pop.style.display = 'block';
  pop.style.top  = Math.min(anchor.bottom + 6, window.innerHeight - 240) + 'px';
  pop.style.left = Math.min(anchor.right  + 6, window.innerWidth  - 280) + 'px';
}

document.getElementById('cp-close').addEventListener('click', () => {
  document.getElementById('ch-popup').style.display = 'none';
});
document.getElementById('cp-pitch').addEventListener('input', e => {
  const ch = channels.find(c => c.id === activeChId) || channels[activeChId];
  if (!ch) return;
  ch.pitch = parseInt(e.target.value, 10);
  document.getElementById('cp-pv').textContent = e.target.value + 'st';
  initAC();
  triggerCh(ch, AC.currentTime);
});
document.getElementById('cp-pan').addEventListener('input', e => {
  const ch = channels.find(c => c.id === activeChId) || channels[activeChId];
  if (!ch) return;
  const v = parseInt(e.target.value, 10);
  ch.pan = v;
  document.getElementById('cp-panv').textContent = v === 0 ? 'C' : (v < 0 ? v + 'L' : v + 'R');
  initAC();
  triggerCh(ch, AC.currentTime);
});
document.getElementById('cp-vol').addEventListener('input', e => {
  const ch = channels.find(c => c.id === activeChId) || channels[activeChId];
  if (!ch) return;
  const v = parseFloat(e.target.value);
  ch.volume = v;
  document.getElementById('cp-vv').textContent = Math.round(v * 100) + '%';
  initAC();
  triggerCh(ch, AC.currentTime);
});
document.getElementById('cp-cut').addEventListener('change', e => {
  const ch = channels.find(c => c.id === activeChId) || channels[activeChId];
  if (!ch) return;
  ch.cutItself = e.target.checked;
});
document.getElementById('cp-preview-btn')?.addEventListener('click', () => {
  const ch = channels.find(c => c.id === activeChId) || channels[activeChId];
  if (!ch) return;
  initAC();
  triggerCh(ch, AC.currentTime);
});
document.addEventListener('click', e => {
  const pop = document.getElementById('ch-popup');
  if (pop.style.display === 'block' && !pop.contains(e.target) && !e.target.closest('.ch-info')) {
    pop.style.display = 'none';
  }
});

/* =============================================================
   13. MIXER & REAL-TIME VISUAL EQUALIZER STUDIO
   ============================================================= */
const MIX_CHANNELS = [
  { name: 'Master', type: 'master' },
  { name: 'Drums', type: 'drums' },
  { name: 'Melody', type: 'piano' },
  { name: 'FX', type: 'fx' }
];

let activeEQSource = 'drums'; // 'drums', 'piano', 'master'

function buildMixerUI() {
  const stripsEl = document.getElementById('mixer-strips');
  if (!stripsEl) return;
  stripsEl.innerHTML = '';

  MIX_CHANNELS.forEach((item, i) => {
    const ch = document.createElement('div');
    ch.className = 'mix-ch' + (item.type === 'master' ? ' master' : '');
    let v = 0.80;
    if (item.type === 'master') v = (masterGain && masterGain.gain) ? masterGain.gain.value : 0.80;
    else if (item.type === 'drums') v = (drumBus && drumBus.gain) ? drumBus.gain.value : 0.75;
    else if (item.type === 'piano') v = (pianoBus && pianoBus.gain) ? pianoBus.gain.value : 0.72;
    else if (item.type === 'fx') v = (fxBus && fxBus.gain) ? fxBus.gain.value : 0.75;

    ch.innerHTML = `
      <div class="mix-name">${item.name}</div>
      <div class="mix-body">
        <input type="range" class="mix-fader" min="0" max="1" step="0.01" value="${v}" title="Громкость ${item.name}">
        <div class="mix-meter mix-meter-stereo" title="Стерео-индикатор ${item.name} (L / R)">
          <div class="mix-bar-col"><div class="mix-bar mix-bar-l" id="mb-${i}-l"></div></div>
          <div class="mix-bar-col"><div class="mix-bar mix-bar-r" id="mb-${i}-r"></div></div>
          <div class="mix-bar" id="mb-${i}" style="display:none;"></div>
        </div>
      </div>
      <div class="mix-val" id="mv-${i}">${Math.round(v * 100)}%</div>
    `;

    ch.querySelector('.mix-fader').addEventListener('input', e => {
      initAC();
      const val = parseFloat(e.target.value);
      if (item.type === 'master' && masterGain) masterGain.gain.value = val;
      if (item.type === 'drums' && drumBus) drumBus.gain.value = val;
      if (item.type === 'piano' && pianoBus) pianoBus.gain.value = val;
      if (item.type === 'fx' && fxBus) fxBus.gain.value = val;
      const mv = document.getElementById('mv-' + i);
      if (mv) mv.textContent = Math.round(val * 100) + '%';
    });

    stripsEl.appendChild(ch);
  });
}

// ──────────────────────────────────────────
// REAL-TIME VISUAL EQUALIZER & SPECTRUM ENGINE
// ──────────────────────────────────────────
let eqCanvas = null, eqCtx = null;
let eqAnimId = null;
let hoveredHandle = null;
let isDraggingHandle = null;

const minFreq = 20, maxFreq = 20000;
const samplePoints = 120;
const testFreqs = new Float32Array(samplePoints);
for (let i = 0; i < samplePoints; i++) {
  testFreqs[i] = minFreq * Math.pow(maxFreq / minFreq, i / (samplePoints - 1));
}
const magL = new Float32Array(samplePoints);
const magM = new Float32Array(samplePoints);
const magH = new Float32Array(samplePoints);
const phaseDummy = new Float32Array(samplePoints);

function freqToCanvasX(f, width) {
  return (Math.log10(f / minFreq) / Math.log10(maxFreq / minFreq)) * width;
}
function canvasXToFreq(x, width) {
  const norm = Math.max(0, Math.min(1, x / width));
  return minFreq * Math.pow(maxFreq / minFreq, norm);
}
function dbToCanvasY(db, height) {
  const clamped = Math.max(-15, Math.min(15, db));
  return height / 2 - (clamped / 15) * (height / 2 - 12);
}
function canvasYToDb(y, height) {
  const norm = (height / 2 - y) / (height / 2 - 12);
  return Math.round(Math.max(-15, Math.min(15, norm * 15)) * 10) / 10;
}

function getActiveFilters() {
  if (activeEQSource === 'piano') {
    return { L: pianoEQ_L, M: pianoEQ_M, H: pianoEQ_H };
  }
  if (activeEQSource === 'master') {
    return { L: masterEQ_L, M: masterEQ_M, H: masterEQ_H };
  }
  if (activeEQSource === 'fx') {
    return { L: fxEQ_L, M: fxEQ_M, H: fxEQ_H };
  }
  return { L: drumEQ_L, M: drumEQ_M, H: drumEQ_H };
}

function updateEQDisplayValues() {
  const filters = getActiveFilters();
  const lVal = filters.L ? filters.L.gain.value : 0;
  const mVal = filters.M ? filters.M.gain.value : 0;
  const hVal = filters.H ? filters.H.gain.value : 0;

  const bL = document.getElementById('badge-eq-l');
  const bM = document.getElementById('badge-eq-m');
  const bH = document.getElementById('badge-eq-h');
  if (bL) bL.textContent = `L: ${lVal > 0 ? '+' : ''}${lVal.toFixed(1)}dB`;
  if (bM) bM.textContent = `M: ${mVal > 0 ? '+' : ''}${mVal.toFixed(1)}dB`;
  if (bH) bH.textContent = `H: ${hVal > 0 ? '+' : ''}${hVal.toFixed(1)}dB`;

  const sL = document.getElementById('studio-eq-l');
  const sM = document.getElementById('studio-eq-m');
  const sH = document.getElementById('studio-eq-h');
  if (sL) sL.value = lVal;
  if (sM) sM.value = mVal;
  if (sH) sH.value = hVal;

  const svL = document.getElementById('studio-eq-l-val');
  const svM = document.getElementById('studio-eq-m-val');
  const svH = document.getElementById('studio-eq-h-val');
  if (svL) svL.textContent = `${lVal > 0 ? '+' : ''}${lVal.toFixed(1)} dB`;
  if (svM) svM.textContent = `${mVal > 0 ? '+' : ''}${mVal.toFixed(1)} dB`;
  if (svH) svH.textContent = `${hVal > 0 ? '+' : ''}${hVal.toFixed(1)} dB`;

  // Also sync top toolbar EQ if drums or piano
  if (activeEQSource === 'drums' || activeEQSource === 'piano') {
    const prefix = activeEQSource === 'piano' ? 'piano' : 'drum';
    const tbL = document.getElementById(`${prefix}-eq-l`);
    const tbM = document.getElementById(`${prefix}-eq-m`);
    const tbH = document.getElementById(`${prefix}-eq-h`);
    if (tbL) tbL.value = lVal;
    if (tbM) tbM.value = mVal;
    if (tbH) tbH.value = hVal;

    const tbLv = document.getElementById(`${prefix}-eq-l-val`);
    const tbMv = document.getElementById(`${prefix}-eq-m-val`);
    const tbHv = document.getElementById(`${prefix}-eq-h-val`);
    if (tbLv) tbLv.textContent = `${lVal > 0 ? '+' : ''}${Math.round(lVal)}dB`;
    if (tbMv) tbMv.textContent = `${mVal > 0 ? '+' : ''}${Math.round(mVal)}dB`;
    if (tbHv) tbHv.textContent = `${hVal > 0 ? '+' : ''}${Math.round(hVal)}dB`;
  }
}

function initVisualEQStudio() {
  eqCanvas = document.getElementById('visual-eq-canvas');
  if (!eqCanvas) return;
  eqCtx = eqCanvas.getContext('2d');

  function resizeCanvas() {
    const rect = eqCanvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      eqCanvas.width = rect.width * (window.devicePixelRatio || 1);
      eqCanvas.height = rect.height * (window.devicePixelRatio || 1);
    }
  }
  window.addEventListener('resize', resizeCanvas);
  setTimeout(resizeCanvas, 50);

  // Tab switching (Drums, Piano, Master)
  document.querySelectorAll('.eq-source-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.eq-source-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      activeEQSource = tab.dataset.source;
      updateEQDisplayValues();
    });
  });

  // Reset button
  document.getElementById('btn-studio-eq-reset')?.addEventListener('click', () => {
    initAC();
    const f = getActiveFilters();
    if (f.L) f.L.gain.value = 0;
    if (f.M) f.M.gain.value = 0;
    if (f.H) f.H.gain.value = 0;
    updateEQDisplayValues();
  });

  // Slider inputs
  const bindStudioSlider = (id, band) => {
    const slider = document.getElementById(id);
    if (!slider) return;
    slider.addEventListener('input', e => {
      initAC();
      const val = parseFloat(e.target.value);
      const f = getActiveFilters();
      if (band === 'L' && f.L) f.L.gain.value = val;
      if (band === 'M' && f.M) f.M.gain.value = val;
      if (band === 'H' && f.H) f.H.gain.value = val;
      updateEQDisplayValues();
    });
  };
  bindStudioSlider('studio-eq-l', 'L');
  bindStudioSlider('studio-eq-m', 'M');
  bindStudioSlider('studio-eq-h', 'H');

  // Canvas Mouse Interaction (Dragging EQ Handles for all channels)
  eqCanvas.addEventListener('mousedown', e => {
    initAC();
    const rect = eqCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const f = getActiveFilters();
    if (!f.L || !f.M || !f.H) return;

    const hL_x = freqToCanvasX(f.L.frequency.value, rect.width);
    const hL_y = dbToCanvasY(f.L.gain.value, rect.height);
    const hM_x = freqToCanvasX(f.M.frequency.value, rect.width);
    const hM_y = dbToCanvasY(f.M.gain.value, rect.height);
    const hH_x = freqToCanvasX(f.H.frequency.value, rect.width);
    const hH_y = dbToCanvasY(f.H.gain.value, rect.height);

    if (Math.hypot(x - hL_x, y - hL_y) < 18) {
      isDraggingHandle = 'L';
    } else if (Math.hypot(x - hM_x, y - hM_y) < 18) {
      isDraggingHandle = 'M';
    } else if (Math.hypot(x - hH_x, y - hH_y) < 18) {
      isDraggingHandle = 'H';
    }
  });

  window.addEventListener('mousemove', e => {
    if (!isDraggingHandle || !eqCanvas) return;
    const rect = eqCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const f = getActiveFilters();
    if (!f.L || !f.M || !f.H) return;

    const newDb = canvasYToDb(y, rect.height);

    if (isDraggingHandle === 'L') {
      f.L.gain.value = newDb;
    } else if (isDraggingHandle === 'M') {
      f.M.gain.value = newDb;
      const newFreq = Math.round(canvasXToFreq(x, rect.width));
      f.M.frequency.value = Math.max(250, Math.min(4000, newFreq));
    } else if (isDraggingHandle === 'H') {
      f.H.gain.value = newDb;
    }
    updateEQDisplayValues();
  });

  window.addEventListener('mouseup', () => {
    isDraggingHandle = null;
  });

  eqCanvas.addEventListener('mousemove', e => {
    const rect = eqCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const f = getActiveFilters();
    if (!f.L || !f.M || !f.H) return;

    const hL_x = freqToCanvasX(f.L.frequency.value, rect.width);
    const hL_y = dbToCanvasY(f.L.gain.value, rect.height);
    const hM_x = freqToCanvasX(f.M.frequency.value, rect.width);
    const hM_y = dbToCanvasY(f.M.gain.value, rect.height);
    const hH_x = freqToCanvasX(f.H.frequency.value, rect.width);
    const hH_y = dbToCanvasY(f.H.gain.value, rect.height);

    if (Math.hypot(x - hL_x, y - hL_y) < 18 || Math.hypot(x - hH_x, y - hH_y) < 18) {
      eqCanvas.style.cursor = 'ns-resize';
      hoveredHandle = Math.hypot(x - hL_x, y - hL_y) < 18 ? 'L' : 'H';
    } else if (Math.hypot(x - hM_x, y - hM_y) < 18) {
      eqCanvas.style.cursor = 'move';
      hoveredHandle = 'M';
    } else {
      eqCanvas.style.cursor = 'crosshair';
      hoveredHandle = null;
    }
  });

  // Real-time Visualizer & Dual-Channel Stereogram Animation Loop
  const meterLevelsL = [0, 0, 0, 0];
  const meterLevelsR = [0, 0, 0, 0];
  const fftBuf = new Uint8Array(256);
  let meterDomCache = null;
  let cachedSpecGrad = null;
  let cachedSpecGradH = 0;

  function renderLoop() {
    eqAnimId = requestAnimationFrame(renderLoop);
    // Не тратим CPU/GPU на FFT и перерисовку канваса, пока микшер скрыт или вкладка неактивна
    if (document.hidden || !eqCanvas || !eqCtx || eqCanvas.offsetParent === null) return;

    const W = eqCanvas.width;
    const H = eqCanvas.height;
    const cssW = eqCanvas.clientWidth || 300;
    const cssH = eqCanvas.clientHeight || 120;
    const dpr = window.devicePixelRatio || 1;

    if (!meterDomCache || !meterDomCache[0]?.l?.isConnected) {
      meterDomCache = [0, 1, 2, 3].map(idx => ({
        l: document.getElementById(`mb-${idx}-l`),
        r: document.getElementById(`mb-${idx}-r`),
        old: document.getElementById(`mb-${idx}`)
      }));
    }

    // 1. Update Dual Stereo VU Meters for all channels (Real Stereo Audio Data)
    const readPeak = (analyser) => {
      if (!analyser) return 0;
      analyser.getByteFrequencyData(fftBuf);
      let p = 0;
      for (let i = 0; i < 64; i++) if (fftBuf[i] > p) p = fftBuf[i];
      return p / 255;
    };

    const meterChannels = [
      { l: masterAnalyserL, r: masterAnalyserR, fallback: masterAnalyser }, // 0: Master
      { l: drumAnalyserL,   r: drumAnalyserR,   fallback: drumAnalyser },   // 1: Drums
      { l: pianoAnalyserL,  r: pianoAnalyserR,  fallback: pianoAnalyser },  // 2: Melody
      { l: fxAnalyserL,     r: fxAnalyserR,     fallback: fxAnalyser }      // 3: FX
    ];

    meterChannels.forEach((pair, idx) => {
      let pL = pair.l ? readPeak(pair.l) : 0;
      let pR = pair.r ? readPeak(pair.r) : 0;
      if (pL === 0 && pR === 0 && pair.fallback) {
        const p = readPeak(pair.fallback);
        pL = p; pR = p;
      }

      meterLevelsL[idx] = Math.max(pL, (meterLevelsL[idx] || 0) * 0.88);
      meterLevelsR[idx] = Math.max(pR, (meterLevelsR[idx] || 0) * 0.88);

      const refs = meterDomCache[idx];
      if (refs.l) refs.l.style.height = Math.round(meterLevelsL[idx] * 100) + '%';
      if (refs.r) refs.r.style.height = Math.round(meterLevelsR[idx] * 100) + '%';
      if (refs.old) refs.old.style.height = Math.round(Math.max(meterLevelsL[idx], meterLevelsR[idx]) * 100) + '%';
    });

    // 2. Clear Canvas
    eqCtx.save();
    eqCtx.scale(dpr, dpr);
    eqCtx.clearRect(0, 0, cssW, cssH);

    // 3. Draw Center Zero-dB Line
    eqCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    eqCtx.lineWidth = 1;
    eqCtx.beginPath();
    eqCtx.moveTo(0, cssH / 2);
    eqCtx.lineTo(cssW, cssH / 2);
    eqCtx.stroke();

    // 4. Draw Real-time Spectrum (FFT) for Active Source (Drums, Melody, Master)
    let curAnalyser = activeEQSource === 'drums' ? (drumAnalyserL || drumAnalyser)
                    : (activeEQSource === 'piano' ? (pianoAnalyserL || pianoAnalyser)
                    : (activeEQSource === 'fx' ? (fxAnalyserL || fxAnalyser)
                    : (masterAnalyserL || masterAnalyser)));

    if (curAnalyser) {
      curAnalyser.getByteFrequencyData(fftBuf);
      const binCount = curAnalyser.frequencyBinCount;
      const barCount = 48;
      const barW = (cssW / barCount) - 1.5;

      if (!cachedSpecGrad || cachedSpecGradH !== cssH) {
        cachedSpecGradH = cssH;
        cachedSpecGrad = eqCtx.createLinearGradient(0, cssH * 0.25, 0, cssH);
        cachedSpecGrad.addColorStop(0, 'rgba(199, 125, 255, 0.85)');
        cachedSpecGrad.addColorStop(0.5, 'rgba(157, 78, 221, 0.55)');
        cachedSpecGrad.addColorStop(1, 'rgba(72, 202, 228, 0.18)');
      }
      eqCtx.fillStyle = cachedSpecGrad;

      for (let b = 0; b < barCount; b++) {
        const binIndex = Math.min(binCount - 1, Math.floor(Math.pow(b / barCount, 2.2) * (binCount * 0.85)));
        const val = fftBuf[binIndex] / 255;
        if (val > 0.02) {
          const barH = val * (cssH * 0.75);
          const bx = b * (barW + 1.5);
          const by = cssH - barH;
          eqCtx.fillRect(bx, by, barW, barH);
        }
      }
    }

    // 5. Draw Mathematical EQ Curve (Frequency Response)
    const filters = getActiveFilters();
    if (filters.L && filters.M && filters.H) {
      filters.L.getFrequencyResponse(testFreqs, magL, phaseDummy);
      filters.M.getFrequencyResponse(testFreqs, magM, phaseDummy);
      filters.H.getFrequencyResponse(testFreqs, magH, phaseDummy);

      eqCtx.beginPath();
      let first = true;
      for (let i = 0; i < samplePoints; i++) {
        const totalMag = magL[i] * magM[i] * magH[i];
        const db = 20 * Math.log10(Math.max(1e-4, totalMag));
        const cx = freqToCanvasX(testFreqs[i], cssW);
        const cy = dbToCanvasY(db, cssH);

        if (first) { eqCtx.moveTo(cx, cy); first = false; }
        else { eqCtx.lineTo(cx, cy); }
      }

      // Stroke glowing curve
      eqCtx.strokeStyle = '#c77dff';
      eqCtx.lineWidth = 2.5;
      eqCtx.shadowColor = '#c77dff';
      eqCtx.shadowBlur = 10;
      eqCtx.stroke();
      eqCtx.shadowBlur = 0;

      // Fill under curve
      eqCtx.lineTo(cssW, cssH / 2);
      eqCtx.lineTo(0, cssH / 2);
      eqCtx.fillStyle = 'rgba(157, 78, 221, 0.12)';
      eqCtx.fill();

      // 6. Draw Interactive Handles for all channels
      const handles = [
        { tag: 'L', freq: filters.L.frequency.value, gain: filters.L.gain.value, col: '#7b2cbf' },
        { tag: 'M', freq: filters.M.frequency.value, gain: filters.M.gain.value, col: '#9d4edd' },
        { tag: 'H', freq: filters.H.frequency.value, gain: filters.H.gain.value, col: '#c77dff' }
      ];

      handles.forEach(h => {
        const hx = freqToCanvasX(h.freq, cssW);
        const hy = dbToCanvasY(h.gain, cssH);
        const isHov = hoveredHandle === h.tag || isDraggingHandle === h.tag;

        // Glowing outer circle
        eqCtx.beginPath();
        eqCtx.arc(hx, hy, isHov ? 9 : 7, 0, Math.PI * 2);
        eqCtx.fillStyle = h.col;
        eqCtx.shadowColor = h.col;
        eqCtx.shadowBlur = isHov ? 14 : 6;
        eqCtx.fill();
        eqCtx.shadowBlur = 0;

        // White center dot
        eqCtx.beginPath();
        eqCtx.arc(hx, hy, 2.5, 0, Math.PI * 2);
        eqCtx.fillStyle = '#ffffff';
        eqCtx.fill();

        // Label
        eqCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        eqCtx.font = '700 9px monospace';
        eqCtx.textAlign = 'center';
        eqCtx.fillText(h.tag, hx, hy - 11);
      });
    }

    eqCtx.restore();
  }

  renderLoop();
}

// Auto-switch visualizer tab when user clicks workspace tabs
document.querySelectorAll('.work-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const ws = tab.dataset.ws;
    if (ws === 'ws-drums') {
      const btn = document.getElementById('tab-eq-drums');
      if (btn) btn.click();
    } else if (ws === 'ws-piano') {
      const btn = document.getElementById('tab-eq-piano');
      if (btn) btn.click();
    }
  });
});

buildMixerUI();
initVisualEQStudio();

/* =============================================================
   14. INITIALIZE UI
   ============================================================= */
buildDrumUI();
buildPianoRollTimeline();
buildPianoRollGrid();
loadServerSamples();

/* =============================================================
   15. SAVE / LOAD PROJECT
   ============================================================= */
const SK = 'wmPro_v5';
document.getElementById('btn-save').addEventListener('click', () => window.WaveStudio?.save());

(function loadProject() {
  const raw = localStorage.getItem(SK);
  if (!raw) return;
  try {
    const d = JSON.parse(raw);
    if (d.bpm) { bpm = d.bpm; document.getElementById('bpm-inp').value = bpm; }
    if (d.barsCount) setBars(d.barsCount);
    if (d.prPresetType) {
      prPresetType = d.prPresetType;
      prPresetSelect.value = prPresetType;
    }
    if (d.channels) {
      while (channels.length < d.channels.length) {
        const i = channels.length;
        channels.push({
          id: i,
          name: `Track ${i + 1}`,
          synthType: 'snare',
          sampleBuf: null,
          steps: new Array(getStepsCount()).fill(false),
          volume: 0.85,
          pitch: 0,
          pan: 0,
          cutItself: false,
          lastSrc: null
        });
      }
      d.channels.forEach((s, i) => {
        if (!channels[i]) return;
        Object.assign(channels[i], {
          name: s.name || channels[i].name,
          steps: s.steps,
          volume: s.volume,
          pitch: s.pitch,
          pan: s.pan,
          cutItself: s.cutItself,
          synthType: s.synthType || channels[i].synthType,
          sampleUrl: s.sampleUrl || null
        });
        if (s.sampleUrl) {
          getSampleBuffer(s.sampleUrl).then(buf => {
            if (buf) {
              channels[i].sampleBuf = buf;
              const chNameEl = document.querySelectorAll('.drum-row')[i]?.querySelector('.ch-name');
              if (chNameEl) chNameEl.textContent = channels[i].name;
            }
          }).catch(e => console.warn(e));
        }
      });
    }
    if (d.eq) {
      initAC();
      if (d.eq.drum && drumEQ_L) {
        drumEQ_L.gain.value = d.eq.drum.l ?? 0;
        drumEQ_M.gain.value = d.eq.drum.m ?? 0;
        drumEQ_H.gain.value = d.eq.drum.h ?? 0;
      }
      if (d.eq.piano && pianoEQ_L) {
        pianoEQ_L.gain.value = d.eq.piano.l ?? 0;
        pianoEQ_M.gain.value = d.eq.piano.m ?? 0;
        pianoEQ_H.gain.value = d.eq.piano.h ?? 0;
      }
      if (d.eq.master && masterEQ_L) {
        masterEQ_L.gain.value = d.eq.master.l ?? 0;
        masterEQ_M.gain.value = d.eq.master.m ?? 0;
        masterEQ_H.gain.value = d.eq.master.h ?? 0;
      }
      updateEQDisplayValues();
    }
    if (d.prNotes) {
      PR_NOTES.length = 0;
      d.prNotes.forEach(n => PR_NOTES.push(n));
    }
    buildDrumUI();
    buildPianoRollTimeline();
    buildPianoRollGrid();
  } catch(e) {
    console.warn('Ошибка загрузки сохраненного проекта:', e);
  }
})();

/* =============================================================
   16. MP3 EXPORT ENGINE (OFFLINE AUDIO CONTEXT + LAMEJS)
   ============================================================= */
function renderOfflineDrum(ctx, dest, ch, t) {
  if (ch.sampleBuf) {
    const src = ctx.createBufferSource();
    src.buffer = ch.sampleBuf;
    src.playbackRate.value = Math.pow(2, ch.pitch / 12) * (halftimeOn ? 0.5 : 1);
    const g = ctx.createGain();
    g.gain.value = ch.volume * 0.78;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = ch.pan / 100;
      src.connect(g); g.connect(p); p.connect(dest);
    } else {
      src.connect(g); g.connect(dest);
    }
    src.start(t);
    return;
  }

  switch (ch.synthType) {
    case 'kick': {
      const o = ctx.createOscillator(), g = ctx.createGain();
      const f = 145 * Math.pow(2, ch.pitch / 12);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(f * 0.28, 28), t + 0.08);
      g.gain.setValueAtTime(ch.volume * 0.72, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + 0.5);
      break;
    }
    case 'snare': {
      const sr = ctx.sampleRate, buf = ctx.createBuffer(1, Math.floor(sr * 0.2), sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass'; filt.frequency.value = 2800; filt.Q.value = 1.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(ch.volume * 0.62, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
      src.connect(filt); filt.connect(g); g.connect(dest);
      src.start(t); src.stop(t + 0.25);

      // Snare body tone
      const osc = ctx.createOscillator(), oscG = ctx.createGain();
      osc.frequency.setValueAtTime(185, t);
      osc.frequency.exponentialRampToValueAtTime(80, t + 0.08);
      oscG.gain.setValueAtTime(ch.volume * 0.38, t);
      oscG.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
      osc.connect(oscG); oscG.connect(dest);
      osc.start(t); osc.stop(t + 0.13);
      break;
    }
    case 'hihat':
    case 'openhat': {
      const isOpen = ch.synthType === 'openhat';
      const mix = ctx.createGain(), filt = ctx.createBiquadFilter();
      filt.type = 'highpass'; filt.frequency.value = 7500;
      filt.connect(mix); mix.connect(dest);
      const d = isOpen ? 0.35 : 0.055;
      [210, 340, 570, 780].forEach(fr => {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr * 8;
        o.connect(filt);
        o.start(t); o.stop(t + d);
      });
      mix.gain.setValueAtTime(ch.volume * 0.16, t);
      mix.gain.exponentialRampToValueAtTime(0.0005, t + d);
      break;
    }
    case 'bass808': {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      const base = 50 * Math.pow(2, ch.pitch / 12);
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(base * 0.55, 1), t + 0.28);
      g.gain.setValueAtTime(ch.volume * 0.65, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.35);
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + 1.4);
      break;
    }
  }
}

function renderOfflinePianoNote(ctx, dest, fullNote, dur, t, sSec) {
  if (prPresetType === 'custom' && prCustomSampleBuf) {
    const src = ctx.createBufferSource();
    src.buffer = prCustomSampleBuf;
    const semitonesFromC4 = noteToMidi(fullNote) - 60;
    src.playbackRate.value = Math.pow(2, semitonesFromC4 / 12) * (halftimeOn ? 0.5 : 1);
    const g = ctx.createGain();
    const hold = Math.max(0.08, dur * sSec);
    g.gain.setValueAtTime(0.68, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + hold + 0.1);
    src.connect(g); g.connect(dest);
    src.start(t);
    try { src.stop(t + hold + 0.15); } catch(e){}
    return;
  }

  const freq = noteFreq(fullNote) * (halftimeOn ? 0.5 : 1);
  if (!freq) return;

  const o = ctx.createOscillator(), g = ctx.createGain(), filt = ctx.createBiquadFilter();
  o.connect(filt); filt.connect(g); g.connect(dest);
  const noteDuration = Math.max(0.06, dur * sSec * 0.95);

  switch (prPresetType) {
    case 'synth_lead':
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(2800, t);
      filt.Q.value = 1.2;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.25, t + 0.015);
      g.gain.setValueAtTime(0.22, t + noteDuration * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.05);
      break;

    case 'synth_808':
      o.type = 'sine';
      o.frequency.setValueAtTime(Math.min(freq, 220), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(freq * 0.4, 25), t + 0.1);
      filt.type = 'lowpass';
      filt.frequency.value = 800;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.35, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.2);
      break;

    case 'synth_bell':
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      filt.type = 'highpass';
      filt.frequency.value = 350;
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.35);
      break;

    case 'synth_pluck':
    default:
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(3200, t);
      filt.frequency.exponentialRampToValueAtTime(300, t + Math.min(0.25, noteDuration));
      filt.Q.value = 1.5;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.26, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + noteDuration + 0.03);
      break;
  }

  o.start(t);
  o.stop(t + noteDuration + 0.4);
}

let mp3EncoderPromise = null;
function loadMP3Encoder() {
  if (window.lamejs) return Promise.resolve();
  if (!mp3EncoderPromise) {
    mp3EncoderPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'lame.min.js';
      script.onload = () => {
        if (window.lamejs) resolve();
        else { script.remove(); reject(new Error('Не удалось загрузить MP3-кодировщик')); }
      };
      script.onerror = () => { script.remove(); reject(new Error('Не удалось загрузить MP3-кодировщик')); };
      document.head.appendChild(script);
    }).catch(error => { mp3EncoderPromise = null; throw error; });
  }
  return mp3EncoderPromise;
}

async function exportProjectToMP3() {
  const exportBtn = document.getElementById('btn-export-mp3');
  if (!exportBtn) return;
  const origBtnContent = exportBtn.innerHTML;
  exportBtn.disabled = true;
  exportBtn.innerHTML = `
    <svg class="spin-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25"></circle>
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"></path>
    </svg>
    <span>Рендеринг...</span>
  `;

  try {
    await loadMP3Encoder();
    initAC();
    const sampleRate = 44100;
    const totalSteps = getStepsCount();
    const sSec = stepSec();
    const loopDuration = sSec * totalSteps;
    // Export the arrangement, or two pattern repeats, plus the release tail.
    const loopsToExport = window.WaveStudio?.songLength() || 2;
    const totalDuration = loopDuration * loopsToExport + 0.8;
    const totalSamples = Math.ceil(sampleRate * totalDuration);

    const OfflineCtxClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineCtxClass) {
      alert('Ваш браузер не поддерживает OfflineAudioContext');
      exportBtn.innerHTML = origBtnContent;
      exportBtn.disabled = false;
      return;
    }
    const offCtx = new OfflineCtxClass(2, totalSamples, sampleRate);

    // Master bus & Master EQ in offline context
    const offMaster = offCtx.createGain();
    const curMasterGain = (masterGain && masterGain.gain) ? masterGain.gain.value : 0.85;
    offMaster.gain.value = curMasterGain;

    const offMasterEQ_L = offCtx.createBiquadFilter(); offMasterEQ_L.type = 'lowshelf'; offMasterEQ_L.frequency.value = 100; if(masterEQ_L) offMasterEQ_L.gain.value = masterEQ_L.gain.value;
    const offMasterEQ_M = offCtx.createBiquadFilter(); offMasterEQ_M.type = 'peaking'; offMasterEQ_M.frequency.value = 1000; if(masterEQ_M) offMasterEQ_M.gain.value = masterEQ_M.gain.value;
    const offMasterEQ_H = offCtx.createBiquadFilter(); offMasterEQ_H.type = 'highshelf'; offMasterEQ_H.frequency.value = 5000; if(masterEQ_H) offMasterEQ_H.gain.value = masterEQ_H.gain.value;

    const offDrumBus = offCtx.createGain(); if(drumBus) offDrumBus.gain.value = drumBus.gain.value;
    const offDrumEQ_L = offCtx.createBiquadFilter(); offDrumEQ_L.type = 'lowshelf'; offDrumEQ_L.frequency.value = 100; if(drumEQ_L) offDrumEQ_L.gain.value = drumEQ_L.gain.value;
    const offDrumEQ_M = offCtx.createBiquadFilter(); offDrumEQ_M.type = 'peaking'; offDrumEQ_M.frequency.value = 1000; if(drumEQ_M) offDrumEQ_M.gain.value = drumEQ_M.gain.value;
    const offDrumEQ_H = offCtx.createBiquadFilter(); offDrumEQ_H.type = 'highshelf'; offDrumEQ_H.frequency.value = 5000; if(drumEQ_H) offDrumEQ_H.gain.value = drumEQ_H.gain.value;
    offDrumBus.connect(offDrumEQ_L); offDrumEQ_L.connect(offDrumEQ_M); offDrumEQ_M.connect(offDrumEQ_H); offDrumEQ_H.connect(offMaster);

    const offPianoBus = offCtx.createGain(); if(pianoBus) offPianoBus.gain.value = pianoBus.gain.value;
    const offPianoEQ_L = offCtx.createBiquadFilter(); offPianoEQ_L.type = 'lowshelf'; offPianoEQ_L.frequency.value = 100; if(pianoEQ_L) offPianoEQ_L.gain.value = pianoEQ_L.gain.value;
    const offPianoEQ_M = offCtx.createBiquadFilter(); offPianoEQ_M.type = 'peaking'; offPianoEQ_M.frequency.value = 1000; if(pianoEQ_M) offPianoEQ_M.gain.value = pianoEQ_M.gain.value;
    const offPianoEQ_H = offCtx.createBiquadFilter(); offPianoEQ_H.type = 'highshelf'; offPianoEQ_H.frequency.value = 5000; if(pianoEQ_H) offPianoEQ_H.gain.value = pianoEQ_H.gain.value;
    offPianoBus.connect(offPianoEQ_L); offPianoEQ_L.connect(offPianoEQ_M); offPianoEQ_M.connect(offPianoEQ_H); offPianoEQ_H.connect(offMaster);

    const offLimiter = offCtx.createDynamicsCompressor();
    offLimiter.threshold.value = -1.5;
    offLimiter.knee.value = 8.0;
    offLimiter.ratio.value = 16.0;
    offLimiter.attack.value = 0.006;
    offLimiter.release.value = 0.18;

    // Connect offMaster -> Master EQ -> Limiter / SoftClip
    offMaster.connect(offMasterEQ_L);
    offMasterEQ_L.connect(offMasterEQ_M);
    offMasterEQ_M.connect(offMasterEQ_H);

    if (softClipOn) {
      const offClip = offCtx.createWaveShaper();
      offClip.curve = buildClipCurve();
      offMasterEQ_H.connect(offClip);
      offClip.connect(offLimiter);
    } else {
      offMasterEQ_H.connect(offLimiter);
    }
    offLimiter.connect(offCtx.destination);

    // Schedule drum channels across the 2 loops
    for (let loop = 0; loop < loopsToExport; loop++) {
      const loopOffset = loop * loopDuration;
      for (let s = 0; s < totalSteps; s++) {
        const t = loopOffset + s * sSec;
        channels.forEach(ch => {
          if (ch.steps[s] && (!window.WaveStudio || window.WaveStudio.enabled(loop, "drums"))) {
            renderOfflineDrum(offCtx, offDrumBus, ch, t);
          }
        });
      }
    }

    // Schedule piano roll notes across the 2 loops
    for (let loop = 0; loop < loopsToExport; loop++) {
      const loopOffset = loop * loopDuration;
      PR_NOTES.forEach(n => {
        if (n.step < totalSteps && (!window.WaveStudio || window.WaveStudio.enabled(loop, "melody"))) {
          const t = loopOffset + n.step * sSec;
          renderOfflinePianoNote(offCtx, offPianoBus, n.fullNote, n.duration, t, sSec);
        }
      });
    }

    // Render offline audio
    const renderedBuffer = await offCtx.startRendering();

    // Update button to encoding state
    exportBtn.innerHTML = `
      <svg class="spin-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
        <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-opacity="0.25"></circle>
        <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"></path>
      </svg>
      <span>Кодирование MP3...</span>
    `;

    // Encode to MP3 using lamejs
    const lame = window.lamejs || (typeof lamejs !== 'undefined' ? lamejs : null);
    if (!lame || !lame.Mp3Encoder) {
      throw new Error('Модуль кодирования MP3 (lamejs) не найден. Обновите страницу.');
    }

    const left = renderedBuffer.getChannelData(0);
    const right = renderedBuffer.numberOfChannels > 1 ? renderedBuffer.getChannelData(1) : left;

    function toInt16(floatArr) {
      const int16 = new Int16Array(floatArr.length);
      for (let i = 0; i < floatArr.length; i++) {
        const s = Math.max(-1, Math.min(1, floatArr[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }
      return int16;
    }

    const left16 = toInt16(left);
    const right16 = toInt16(right);

    const mp3enc = new lame.Mp3Encoder(2, sampleRate, 192); // 192 kbps stereo MP3
    const mp3Chunks = [];
    const blockSize = 1152;

    for (let i = 0; i < left16.length; i += blockSize) {
      const lChunk = left16.subarray(i, i + blockSize);
      const rChunk = right16.subarray(i, i + blockSize);
      const mp3buf = mp3enc.encodeBuffer(lChunk, rChunk);
      if (mp3buf.length > 0) mp3Chunks.push(mp3buf);
    }
    const endBuf = mp3enc.flush();
    if (endBuf.length > 0) mp3Chunks.push(endBuf);

    const blob = new Blob(mp3Chunks, { type: 'audio/mp3' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WaveMusic_Track_${bpm}BPM_${barsCount * loopsToExport}bars.mp3`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 15000);

    exportBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#43f296" stroke-width="2.5">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
      <span style="color:#43f296;">Скачано!</span>
    `;
    setTimeout(() => {
      exportBtn.innerHTML = origBtnContent;
      exportBtn.disabled = false;
    }, 2200);

  } catch (err) {
    console.error('Ошибка экспорта в MP3:', err);
    alert('Ошибка при создании MP3: ' + err.message);
    exportBtn.innerHTML = origBtnContent;
    exportBtn.disabled = false;
  }
}

document.getElementById('btn-export-mp3')?.addEventListener('click', () => window.WaveStudio ? window.WaveStudio.export() : exportProjectToMP3());

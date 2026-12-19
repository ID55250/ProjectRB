// Synthesised sound effects (Web Audio) — no audio files to download.

import { prefs } from './prefs.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = prefs.muted;

function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Browsers only allow audio after a user gesture.
if (typeof window !== 'undefined') {
  const unlock = () => {
    audio();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; delay?: number; slide?: number } = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * opts.slide), t0 + dur);
  const peak = opts.gain ?? 0.5;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, opts: { gain?: number; delay?: number; filter?: number } = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = opts.filter ?? 1800;
  const g = ac.createGain();
  g.gain.value = opts.gain ?? 0.3;
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  get muted() {
    return muted;
  },
  setMuted(v: boolean) {
    muted = v;
    prefs.muted = v;
    if (v && ctx) void ctx.suspend();
    if (!v) audio();
  },
  click: () => tone(660, 0.06, { type: 'triangle', gain: 0.25 }),
  select: () => tone(880, 0.08, { type: 'triangle', gain: 0.25, slide: 1.2 }),
  tick: () => tone(1200, 0.05, { type: 'square', gain: 0.12 }),
  urgent: () => tone(1500, 0.08, { type: 'square', gain: 0.18 }),
  count: () => tone(520, 0.16, { type: 'triangle', gain: 0.45 }),
  go: () => {
    tone(784, 0.18, { type: 'triangle', gain: 0.5 });
    tone(1046, 0.28, { type: 'triangle', gain: 0.45, delay: 0.08 });
  },
  flip: () => {
    noise(0.12, { gain: 0.25, filter: 2400 });
    tone(420, 0.1, { type: 'sine', gain: 0.25, slide: 1.8 });
  },
  lock: () => {
    tone(392, 0.07, { type: 'square', gain: 0.18 });
    tone(587, 0.12, { type: 'square', gain: 0.18, delay: 0.06 });
  },
  correct: () => {
    tone(659, 0.12, { type: 'triangle', gain: 0.45 });
    tone(880, 0.12, { type: 'triangle', gain: 0.45, delay: 0.09 });
    tone(1318, 0.3, { type: 'triangle', gain: 0.4, delay: 0.18 });
  },
  wrong: () => {
    tone(220, 0.22, { type: 'sawtooth', gain: 0.22, slide: 0.7 });
    tone(165, 0.28, { type: 'sawtooth', gain: 0.18, delay: 0.1, slide: 0.7 });
  },
  reveal: () => {
    noise(0.5, { gain: 0.18, filter: 900 });
    tone(330, 0.4, { type: 'sine', gain: 0.3, slide: 2 });
  },
  whistle: () => {
    tone(2600, 0.18, { type: 'sine', gain: 0.25 });
    tone(2600, 0.42, { type: 'sine', gain: 0.25, delay: 0.24 });
  },
  pop: () => tone(980, 0.05, { type: 'sine', gain: 0.2, slide: 1.4 }),
  join: () => tone(740, 0.1, { type: 'triangle', gain: 0.3, slide: 1.3 }),
  win: () => {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.38, delay: i * 0.11 }));
    noise(1.2, { gain: 0.12, filter: 3200, delay: 0.5 });
  },
};

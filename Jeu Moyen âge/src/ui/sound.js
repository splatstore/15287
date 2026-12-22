import { store } from './dom.js';

/** Sons synthétisés : aucun fichier à charger. */
let ctx = null;
let muted = store.get('avant-hiver.muet') === true;

export const isMuted = () => muted;
export function toggleMuted() {
  muted = !muted;
  store.set('avant-hiver.muet', muted);
  return muted;
}

function tone({ freq, to = freq, time = 0.2, type = 'triangle', gain = 0.12, delay = 0 }) {
  const t = ctx.currentTime + delay, osc = ctx.createOscillator(), amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + time);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t); osc.stop(t + time + 0.02);
}

function noise({ time = 0.3, gain = 0.2, cutoff = 900, delay = 0 }) {
  const t = ctx.currentTime + delay, length = Math.ceil(ctx.sampleRate * time);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
  source.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = cutoff; amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(t);
}

const SOUNDS = {
  select: () => tone({ freq: 520, to: 620, time: 0.07, gain: 0.05 }),
  shoot: () => noise({ time: 0.18, gain: 0.12, cutoff: 3200 }),
  hit: () => { noise({ time: 0.25, gain: 0.35, cutoff: 700 }); tone({ freq: 130, to: 55, time: 0.22, gain: 0.25 }); },
  crash: () => { noise({ time: 0.9, gain: 0.45, cutoff: 480 }); tone({ freq: 90, to: 32, time: 0.7, gain: 0.3 }); },
  build: () => [0, 0.09, 0.18].forEach((delay) => tone({ freq: 760, to: 480, time: 0.06, type: 'square', gain: 0.035, delay })),
  evolve: () => [392, 494, 587, 784].forEach((freq, i) => tone({ freq, time: 0.32, gain: 0.08, delay: i * 0.08 })),
  move: () => noise({ time: 0.4, gain: 0.16, cutoff: 420 }),
  winter: () => { noise({ time: 1.3, gain: 0.14, cutoff: 1500 }); tone({ freq: 880, to: 700, time: 1, type: 'sine', gain: 0.03 }); },
  roar: () => { noise({ time: 1.3, gain: 0.5, cutoff: 520 }); tone({ freq: 210, to: 60, time: 1.2, type: 'sawtooth', gain: 0.13 }); tone({ freq: 140, to: 45, time: 1.3, type: 'sawtooth', gain: 0.13 }); },
  fire: () => noise({ time: 0.6, gain: 0.28, cutoff: 1300 }),
  thunder: () => { noise({ time: 0.12, gain: 0.5, cutoff: 6000 }); noise({ time: 1, gain: 0.5, cutoff: 300, delay: 0.05 }); },
  quake: () => { noise({ time: 2.2, gain: 0.6, cutoff: 170 }); tone({ freq: 46, to: 30, time: 2, gain: 0.3 }); },
  fall: () => tone({ freq: 1100, to: 130, time: 0.95, type: 'sine', gain: 0.09 }),
  boom: () => { noise({ time: 1.7, gain: 0.8, cutoff: 420 }); tone({ freq: 85, to: 24, time: 1.2, gain: 0.45 }); },
  crumble: () => { noise({ time: 1.1, gain: 0.55, cutoff: 260 }); tone({ freq: 70, to: 32, time: 0.9, gain: 0.25 }); },
  shove: () => { noise({ time: 0.25, gain: 0.45, cutoff: 700 }); tone({ freq: 150, to: 60, time: 0.3, gain: 0.25 }); },
  coin: () => [1320, 1760].forEach((freq, i) => tone({ freq, time: 0.12, type: 'sine', gain: 0.06, delay: i * 0.07 })),
  omen: () => [330, 311].forEach((freq, i) => tone({ freq, time: 0.6, type: 'sawtooth', gain: 0.05, delay: i * 0.3 })),
  victory: () => [392, 392, 523, 659, 784].forEach((freq, i) => tone({ freq, time: 0.5, type: 'sawtooth', gain: 0.05, delay: i * 0.16 })),
};

export function play(name) {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    SOUNDS[name]();
  } catch { /* le son est un agrément */ }
}

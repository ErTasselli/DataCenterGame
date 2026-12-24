// All sound is synthesised with WebAudio, so there are no asset files.

export interface AudioSettings {
  volume: number;
  effects: boolean;
  ambience: boolean;
}

const KEY = 'dct.audio';

function loadSettings(): AudioSettings {
  const fallback = { volume: 0.5, effects: true, ambience: false };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return fallback;
  }
}

export const audio: AudioSettings = typeof localStorage === 'undefined' ? { volume: 0, effects: false, ambience: false } : loadSettings();

let ctx: AudioContext | null = null;
let hum: GainNode | null = null;

function context(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Browsers only allow audio after a gesture; call from the first click. */
export function unlockAudio() {
  if (context()) applyAmbience();
}

export function saveAudio(patch: Partial<AudioSettings>) {
  Object.assign(audio, patch);
  localStorage.setItem(KEY, JSON.stringify(audio));
  applyAmbience();
}

function applyAmbience() {
  const c = ctx;
  if (!c) return;
  if (!hum && audio.ambience) {
    // Low server-room hum: two detuned oscillators through a low-pass filter.
    hum = c.createGain();
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    for (const f of [55, 110.7]) {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start();
    }
    filter.connect(hum).connect(c.destination);
  }
  if (hum) hum.gain.value = audio.ambience ? 0.05 * audio.volume : 0;
}

function tone(freq: number, start: number, length: number, type: OscillatorType = 'square', level = 0.12) {
  if (!audio.effects || audio.volume <= 0) return;
  const c = context();
  if (!c) return;
  const t = c.currentTime + start;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(level * audio.volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + length);
}

export const sfx = {
  click: () => tone(660, 0, 0.05, 'square', 0.06),
  place: () => {
    tone(220, 0, 0.08, 'square');
    tone(440, 0.05, 0.1, 'square');
  },
  error: () => {
    tone(180, 0, 0.12, 'sawtooth');
    tone(130, 0.1, 0.16, 'sawtooth');
  },
  money: () => {
    tone(988, 0, 0.07, 'square', 0.08);
    tone(1319, 0.07, 0.18, 'square', 0.08);
  },
  levelUp: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.22, 'square', 0.1)),
  alert: () => {
    tone(880, 0, 0.14, 'triangle', 0.2);
    tone(622, 0.16, 0.2, 'triangle', 0.2);
  },
  chat: () => tone(1200, 0, 0.06, 'sine', 0.1),
};

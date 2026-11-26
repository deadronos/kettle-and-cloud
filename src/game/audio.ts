import { useGameStore } from './store';

let ctx: AudioContext | null = null;
let lastPlinkAt = 0;
let lastChimeAt = 0;

// Warm C-major pentatonic frequencies for cozy kalimba/marimba tones
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

function getAudioContext(): AudioContext | null {
  if (!useGameStore.getState().soundEnabled) return null;
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }
  return ctx;
}

export function resumeAudioOnGesture(): void {
  const audio = getAudioContext();
  if (audio && audio.state === 'suspended') {
    void audio.resume();
  }
}

export function playRainPlink(slotIndex: number, golden: boolean): void {
  const nowMs = performance.now();
  if (nowMs - lastPlinkAt < 110) return;
  lastPlinkAt = nowMs;

  const audio = getAudioContext();
  if (!audio) return;

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();

  const baseFreq = PENTATONIC[(slotIndex + (golden ? 2 : 0)) % PENTATONIC.length];
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq * (golden ? 1.5 : 1), now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.02, now + 0.14);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(golden ? 0.055 : 0.032, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

export function playTeaChime(): void {
  const nowMs = performance.now();
  if (nowMs - lastChimeAt < 220) return;
  lastChimeAt = nowMs;

  const audio = getAudioContext();
  if (!audio) return;

  const now = audio.currentTime;
  const notes = [392.0, 523.25, 659.25];
  notes.forEach((freq, idx) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    const start = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.035, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(start);
    osc.stop(start + 0.48);
  });
}

export function playKettleStoke(): void {
  const audio = getAudioContext();
  if (!audio) return;

  const now = audio.currentTime;
  const bufferSize = Math.floor(audio.sampleRate * 0.22);
  const buffer = audio.createBuffer(1, bufferSize, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
  }

  const noise = audio.createBufferSource();
  noise.buffer = buffer;

  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.Q.setValueAtTime(1.4, now);

  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(audio.destination);
  noise.start(now);
}

export function playCatPurr(): void {
  const audio = getAudioContext();
  if (!audio) return;

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const lfo = audio.createOscillator();
  const lfoGain = audio.createGain();
  const gain = audio.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(92, now);

  lfo.frequency.setValueAtTime(24, now);
  lfoGain.gain.setValueAtTime(0.025, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.055, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);
  osc.connect(gain);
  gain.connect(audio.destination);

  osc.start(now);
  lfo.start(now);
  osc.stop(now + 0.68);
  lfo.stop(now + 0.68);
}

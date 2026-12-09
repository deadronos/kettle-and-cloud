import { useGameStore } from './store';

interface AmbientNodes {
  masterCompressor: DynamicsCompressorNode;
  ambienceMasterGain: GainNode;
  sfxMasterGain: GainNode;
  simmerBodySource: AudioBufferSourceNode;
  simmerBodyFilter: BiquadFilterNode;
  simmerBodyGain: GainNode;
  simmerHissSource: AudioBufferSourceNode;
  simmerHissFilter: BiquadFilterNode;
  simmerHissGain: GainNode;
  simmerLfo: OscillatorNode;
  simmerLfoGain: GainNode;
  rainWashSource: AudioBufferSourceNode;
  rainBandpass: BiquadFilterNode;
  rainLowpass: BiquadFilterNode;
  rainWashGain: GainNode;
  dropletBuffer: AudioBuffer;
}

let ctx: AudioContext | null = null;
let nodes: AmbientNodes | null = null;
let userGestureUnlocked = false;
let lastPlinkAt = 0;
let lastChimeAt = 0;
let patterAccum = 0;
let activeDroplets = 0;
let lastSteamRate = 0.95;
let lastRainRate = 0;

// Warm C-major pentatonic frequencies for cozy kalimba/marimba tones
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

/**
 * Generates a seamlessly loopable noise buffer via equal-power head/tail crossfade
 * so looping never produces clicks or boundary discontinuities.
 */
function createSeamlessNoiseBuffer(
  audio: AudioContext,
  durationSec: number,
  kind: 'brown' | 'pink',
): AudioBuffer {
  const sampleRate = audio.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.35), Math.floor(length * 0.25));
  const totalSamples = length + fadeSamples;
  const raw = new Float32Array(totalSamples);

  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < totalSamples; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.024 * white) / 1.024;
      raw[i] = last * 3.2;
    }
  } else {
    // Paul Kellet's refined pink-noise filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < totalSamples; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }

  const buffer = audio.createBuffer(1, length, sampleRate);
  const out = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    if (i < fadeSamples) {
      const t = i / fadeSamples;
      const headWeight = Math.sin(t * Math.PI * 0.5);
      const tailWeight = Math.cos(t * Math.PI * 0.5);
      out[i] = Math.max(-1, Math.min(1, raw[i] * headWeight + raw[length + i] * tailWeight));
    } else {
      out[i] = Math.max(-1, Math.min(1, raw[i]));
    }
  }

  return buffer;
}

/**
 * Generates a short soft water-droplet impulse with smooth attack and decay.
 */
function createDropletBuffer(audio: AudioContext): AudioBuffer {
  const sampleRate = audio.sampleRate;
  const length = Math.floor(sampleRate * 0.055);
  const attackSamples = Math.max(1, Math.floor(sampleRate * 0.004));
  const buffer = audio.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const attackEnv = i < attackSamples ? i / attackSamples : 1;
    const decayEnv = Math.exp(-i / (length * 0.28));
    data[i] = (Math.random() * 2 - 1) * attackEnv * decayEnv;
  }
  return buffer;
}

function buildAudioGraph(audio: AudioContext): AmbientNodes {
  const now = audio.currentTime;

  const masterCompressor = audio.createDynamicsCompressor();
  masterCompressor.threshold.setValueAtTime(-14, now);
  masterCompressor.knee.setValueAtTime(18, now);
  masterCompressor.ratio.setValueAtTime(4, now);
  masterCompressor.attack.setValueAtTime(0.01, now);
  masterCompressor.release.setValueAtTime(0.2, now);
  masterCompressor.connect(audio.destination);

  const ambienceMasterGain = audio.createGain();
  ambienceMasterGain.gain.setValueAtTime(0, now);
  ambienceMasterGain.connect(masterCompressor);

  const sfxMasterGain = audio.createGain();
  sfxMasterGain.gain.setValueAtTime(0, now);
  sfxMasterGain.connect(masterCompressor);

  const brownBuffer = createSeamlessNoiseBuffer(audio, 6, 'brown');
  const pinkBuffer = createSeamlessNoiseBuffer(audio, 6, 'pink');
  const dropletBuffer = createDropletBuffer(audio);

  // Kettle simmer body (warm filtered brown noise)
  const simmerBodySource = audio.createBufferSource();
  simmerBodySource.buffer = brownBuffer;
  simmerBodySource.loop = true;

  const simmerBodyFilter = audio.createBiquadFilter();
  simmerBodyFilter.type = 'lowpass';
  simmerBodyFilter.frequency.setValueAtTime(280, now);
  simmerBodyFilter.Q.setValueAtTime(0.95, now);

  const simmerBodyGain = audio.createGain();
  simmerBodyGain.gain.setValueAtTime(0, now);

  // Subtle organic kettle breathing LFO
  const simmerLfo = audio.createOscillator();
  simmerLfo.type = 'sine';
  simmerLfo.frequency.setValueAtTime(0.17, now);
  const simmerLfoGain = audio.createGain();
  simmerLfoGain.gain.setValueAtTime(38, now);
  simmerLfo.connect(simmerLfoGain);
  simmerLfoGain.connect(simmerBodyFilter.frequency);

  simmerBodySource.connect(simmerBodyFilter);
  simmerBodyFilter.connect(simmerBodyGain);
  simmerBodyGain.connect(ambienceMasterGain);

  // Subtle steam whisper overtone (soft bandpass pink noise)
  const simmerHissSource = audio.createBufferSource();
  simmerHissSource.buffer = pinkBuffer;
  simmerHissSource.loop = true;

  const simmerHissFilter = audio.createBiquadFilter();
  simmerHissFilter.type = 'bandpass';
  simmerHissFilter.frequency.setValueAtTime(1180, now);
  simmerHissFilter.Q.setValueAtTime(0.85, now);

  const simmerHissGain = audio.createGain();
  simmerHissGain.gain.setValueAtTime(0, now);

  simmerHissSource.connect(simmerHissFilter);
  simmerHissFilter.connect(simmerHissGain);
  simmerHissGain.connect(ambienceMasterGain);

  // Gentle rain patter wash (bandpass + lowpass pink noise)
  const rainWashSource = audio.createBufferSource();
  rainWashSource.buffer = pinkBuffer;
  rainWashSource.loop = true;

  const rainBandpass = audio.createBiquadFilter();
  rainBandpass.type = 'bandpass';
  rainBandpass.frequency.setValueAtTime(1850, now);
  rainBandpass.Q.setValueAtTime(0.6, now);

  const rainLowpass = audio.createBiquadFilter();
  rainLowpass.type = 'lowpass';
  rainLowpass.frequency.setValueAtTime(3200, now);
  rainLowpass.Q.setValueAtTime(0.7, now);

  const rainWashGain = audio.createGain();
  rainWashGain.gain.setValueAtTime(0, now);

  rainWashSource.connect(rainBandpass);
  rainBandpass.connect(rainLowpass);
  rainLowpass.connect(rainWashGain);
  rainWashGain.connect(ambienceMasterGain);

  simmerBodySource.start(now);
  simmerHissSource.start(now + 0.05);
  rainWashSource.start(now + 0.11);
  simmerLfo.start(now);

  return {
    masterCompressor,
    ambienceMasterGain,
    sfxMasterGain,
    simmerBodySource,
    simmerBodyFilter,
    simmerBodyGain,
    simmerHissSource,
    simmerHissFilter,
    simmerHissGain,
    simmerLfo,
    simmerLfoGain,
    rainWashSource,
    rainBandpass,
    rainLowpass,
    rainWashGain,
    dropletBuffer,
  };
}

function ensureAudioContext(allowCreate: boolean): AudioContext | null {
  if (typeof window === 'undefined') return null;

  if (!ctx) {
    if (!allowCreate || !userGestureUnlocked) return null;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }

  if (!nodes) {
    nodes = buildAudioGraph(ctx);
    syncMasterGains();
  }

  return ctx;
}

function syncMasterGains(): void {
  if (!ctx || !nodes) return;
  const { ambienceEnabled, ambienceVolume, sfxEnabled, sfxVolume, motionPaused } =
    useGameStore.getState();
  const now = ctx.currentTime;

  const targetAmbience = ambienceEnabled ? ambienceVolume : 0;
  const targetSfx = sfxEnabled ? sfxVolume : 0;

  nodes.ambienceMasterGain.gain.setTargetAtTime(targetAmbience, now, 0.12);
  nodes.sfxMasterGain.gain.setTargetAtTime(targetSfx, now, 0.03);

  applyAmbientFlowParameters(lastSteamRate, lastRainRate, motionPaused);
}

function applyAmbientFlowParameters(steamRate: number, rainRate: number, paused: boolean): void {
  if (!ctx || !nodes) return;
  const { ambienceEnabled, ambienceVolume } = useGameStore.getState();
  const now = ctx.currentTime;

  const steamNorm = 1 - Math.exp(-Math.max(0, steamRate) / 2.2);
  const rainNorm = 1 - Math.exp(-Math.max(0, rainRate) / 2.2);

  const active = ambienceEnabled && ambienceVolume > 0.001;
  const simmerBodyTarget = !active ? 0 : paused ? 0.042 : 0.085 + steamNorm * 0.075;
  const simmerCutoffTarget = paused ? 210 : 250 + steamNorm * 195;
  const simmerHissTarget = !active ? 0 : paused ? 0.003 : 0.011 + steamNorm * 0.025;
  const simmerHissFreqTarget = 1040 + steamNorm * 460;

  const rainWashTarget = !active || paused ? 0 : rainNorm * 0.055;
  const rainCutoffTarget = 2500 + rainNorm * 1700;

  nodes.simmerBodyGain.gain.setTargetAtTime(simmerBodyTarget, now, 0.22);
  nodes.simmerBodyFilter.frequency.setTargetAtTime(simmerCutoffTarget, now, 0.25);
  nodes.simmerHissGain.gain.setTargetAtTime(simmerHissTarget, now, 0.22);
  nodes.simmerHissFilter.frequency.setTargetAtTime(simmerHissFreqTarget, now, 0.25);
  nodes.rainWashGain.gain.setTargetAtTime(rainWashTarget, now, 0.2);
  nodes.rainLowpass.frequency.setTargetAtTime(rainCutoffTarget, now, 0.22);
}

function spawnRainDropletPatter(audio: AudioContext, graph: AmbientNodes, rainNorm: number): void {
  if (activeDroplets >= 10) return;

  const now = audio.currentTime;
  const src = audio.createBufferSource();
  src.buffer = graph.dropletBuffer;

  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1250 + Math.random() * 2100, now);
  filter.Q.setValueAtTime(2.4 + Math.random() * 2.1, now);

  const gain = audio.createGain();
  const amp = (0.009 + Math.random() * 0.014) * (0.35 + 0.65 * rainNorm);
  gain.gain.setValueAtTime(amp, now);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(graph.ambienceMasterGain);

  activeDroplets += 1;
  src.onended = () => {
    activeDroplets = Math.max(0, activeDroplets - 1);
    src.disconnect();
    filter.disconnect();
    gain.disconnect();
  };

  src.start(now);
}

export function resumeAudioOnGesture(): void {
  userGestureUnlocked = true;
  const { ambienceEnabled, sfxEnabled } = useGameStore.getState();
  if (!ambienceEnabled && !sfxEnabled) return;

  const audio = ensureAudioContext(true);
  if (!audio) return;

  if (audio.state === 'suspended') {
    void audio.resume().then(() => {
      syncMasterGains();
    });
  } else {
    syncMasterGains();
  }
}

export function updateAmbientAudio(
  rawDt: number,
  steamRate: number,
  rainRate: number,
  motionPaused: boolean,
): void {
  lastSteamRate = steamRate;
  lastRainRate = rainRate;

  const { ambienceEnabled, ambienceVolume } = useGameStore.getState();
  if (!ctx || !nodes || ctx.state !== 'running') return;

  applyAmbientFlowParameters(steamRate, rainRate, motionPaused);

  if (!ambienceEnabled || ambienceVolume <= 0.001 || motionPaused) {
    patterAccum = 0;
    return;
  }

  const dt = Math.min(Math.max(rawDt, 0), 0.1);
  const rainNorm = 1 - Math.exp(-Math.max(0, rainRate) / 2.2);
  if (rainNorm <= 0.02) {
    patterAccum = 0;
    return;
  }

  const dropsPerSec = 1.1 + rainNorm * 9.5;
  patterAccum += dt * dropsPerSec;

  let spawned = 0;
  while (patterAccum >= 1 && spawned < 2) {
    patterAccum -= 1;
    spawnRainDropletPatter(ctx, nodes, rainNorm);
    spawned += 1;
  }
  if (patterAccum > 1) {
    patterAccum = 1;
  }
}

export function initAudioLifecycle(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleGesture = () => {
    userGestureUnlocked = true;
    const { ambienceEnabled, sfxEnabled } = useGameStore.getState();
    if (ambienceEnabled || sfxEnabled) {
      resumeAudioOnGesture();
    }
  };

  window.addEventListener('pointerdown', handleGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleGesture, { capture: true, passive: true });

  const unsubscribe = useGameStore.subscribe((state, prevState) => {
    const audioChanged =
      state.ambienceEnabled !== prevState.ambienceEnabled ||
      state.sfxEnabled !== prevState.sfxEnabled ||
      state.ambienceVolume !== prevState.ambienceVolume ||
      state.sfxVolume !== prevState.sfxVolume ||
      state.motionPaused !== prevState.motionPaused;

    if (!audioChanged) return;

    if ((state.ambienceEnabled || state.sfxEnabled) && userGestureUnlocked) {
      const audio = ensureAudioContext(true);
      if (audio && audio.state === 'suspended') {
        void audio.resume().then(() => {
          syncMasterGains();
        });
        return;
      }
    }

    syncMasterGains();
  });

  return () => {
    window.removeEventListener('pointerdown', handleGesture, { capture: true });
    window.removeEventListener('keydown', handleGesture, { capture: true });
    unsubscribe();
    disposeAudio();
  };
}

export function disposeAudio(): void {
  patterAccum = 0;
  activeDroplets = 0;

  if (nodes) {
    const graph = nodes;
    nodes = null;
    try {
      graph.simmerBodySource.stop();
      graph.simmerHissSource.stop();
      graph.rainWashSource.stop();
      graph.simmerLfo.stop();
    } catch {
      // Ignore already-stopped nodes during cleanup
    }
    graph.simmerBodySource.disconnect();
    graph.simmerHissSource.disconnect();
    graph.rainWashSource.disconnect();
    graph.simmerLfo.disconnect();
    graph.ambienceMasterGain.disconnect();
    graph.sfxMasterGain.disconnect();
    graph.masterCompressor.disconnect();
  }

  if (ctx) {
    const audio = ctx;
    ctx = null;
    if (audio.state !== 'closed') {
      void audio.close().catch(() => {
        // Ignore close errors during teardown
      });
    }
  }
}

function getSfxTarget(): { audio: AudioContext; destination: AudioNode } | null {
  const { sfxEnabled, sfxVolume } = useGameStore.getState();
  if (!sfxEnabled || sfxVolume <= 0.001 || !userGestureUnlocked) return null;

  const audio = ensureAudioContext(true);
  if (!audio || !nodes) return null;
  if (audio.state === 'suspended') {
    void audio.resume();
  }
  if (audio.state !== 'running') return null;

  return { audio, destination: nodes.sfxMasterGain };
}

export function playRainPlink(slotIndex: number, golden: boolean): void {
  const nowMs = performance.now();
  if (nowMs - lastPlinkAt < 110) return;
  lastPlinkAt = nowMs;

  const target = getSfxTarget();
  if (!target) return;
  const { audio, destination } = target;

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();

  const baseFreq = PENTATONIC[(slotIndex + (golden ? 2 : 0)) % PENTATONIC.length];
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq * (golden ? 1.5 : 1), now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.02, now + 0.14);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(golden ? 0.065 : 0.038, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

  osc.connect(gain);
  gain.connect(destination);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(now);
  osc.stop(now + 0.26);
}

export function playTeaChime(): void {
  const nowMs = performance.now();
  if (nowMs - lastChimeAt < 220) return;
  lastChimeAt = nowMs;

  const target = getSfxTarget();
  if (!target) return;
  const { audio, destination } = target;

  const now = audio.currentTime;
  const notes = [392.0, 523.25, 659.25];
  notes.forEach((freq, idx) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    const start = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.042, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);

    osc.connect(gain);
    gain.connect(destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(start);
    osc.stop(start + 0.48);
  });
}

export function playKettleStoke(): void {
  const target = getSfxTarget();
  if (!target) return;
  const { audio, destination } = target;

  const now = audio.currentTime;
  const bufferSize = Math.floor(audio.sampleRate * 0.22);
  const attackSamples = Math.max(1, Math.floor(audio.sampleRate * 0.006));
  const buffer = audio.createBuffer(1, bufferSize, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const attack = i < attackSamples ? i / attackSamples : 1;
    data[i] = (Math.random() * 2 - 1) * attack * Math.exp(-i / (bufferSize * 0.45));
  }

  const noise = audio.createBufferSource();
  noise.buffer = buffer;

  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.Q.setValueAtTime(1.4, now);

  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.075, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  noise.onended = () => {
    noise.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
  noise.start(now);
}

export function playCatPurr(): void {
  const target = getSfxTarget();
  if (!target) return;
  const { audio, destination } = target;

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
  gain.gain.linearRampToValueAtTime(0.068, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);
  osc.connect(gain);
  gain.connect(destination);

  osc.onended = () => {
    osc.disconnect();
    lfo.disconnect();
    lfoGain.disconnect();
    gain.disconnect();
  };

  osc.start(now);
  lfo.start(now);
  osc.stop(now + 0.68);
  lfo.stop(now + 0.68);
}

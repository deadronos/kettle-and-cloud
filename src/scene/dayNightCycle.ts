import * as THREE from 'three';
import type { LightingPhase, RoomMood } from '../game/types';

export interface MoodAtmosphere {
  bg: string;
  ambient: string;
  ambientInt: number;
  sunColor: string;
  sunInt: number;
  sunPos: [number, number, number];
  fillColor: string;
  fillInt: number;
  sparkleColor: string;
  skyTop: string;
  skyHorizon: string;
  hillFar: string;
  hillNear: string;
  cloudTint: string;
}

export const MOOD_ATMOSPHERE: Record<LightingPhase, MoodAtmosphere> = {
  morning: {
    bg: '#e9efe7',
    ambient: '#f7f5ee',
    ambientInt: 0.95,
    sunColor: '#fff6de',
    sunInt: 1.7,
    sunPos: [3.2, 6.2, -3.4],
    fillColor: '#cfe4f5',
    fillInt: 0.55,
    sparkleColor: '#fff4c7',
    skyTop: '#a9cfe5',
    skyHorizon: '#f4efe0',
    hillFar: '#9eb6ac',
    hillNear: '#74947e',
    cloudTint: '#fffdf8',
  },
  golden: {
    bg: '#efe3d1',
    ambient: '#ffebd2',
    ambientInt: 0.85,
    sunColor: '#ffb76b',
    sunInt: 2.05,
    sunPos: [4.2, 4.6, -2.8],
    fillColor: '#ffd4a3',
    fillInt: 0.55,
    sparkleColor: '#ffd984',
    skyTop: '#d48d72',
    skyHorizon: '#ffdca8',
    hillFar: '#947885',
    hillNear: '#6e5860',
    cloudTint: '#ffe3bd',
  },
  twilight: {
    bg: '#23283b',
    ambient: '#6f7ca6',
    ambientInt: 0.65,
    sunColor: '#9eb8f0',
    sunInt: 0.95,
    sunPos: [-2.5, 5.5, -4.0],
    fillColor: '#ffad66',
    fillInt: 0.5,
    sparkleColor: '#c8d9ff',
    skyTop: '#161b33',
    skyHorizon: '#3d4670',
    hillFar: '#272f4f',
    hillNear: '#1b223a',
    cloudTint: '#7a87b3',
  },
};

export const AUTO_CYCLE_DURATION_SEC = 72;

export interface CycleSample {
  phase: LightingPhase;
  weights: { morning: number; golden: number; twilight: number };
  cycleProgress: number; // 0..1
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes discrete phase and smooth blending weights for the current mood and cycle clock.
 */
export function sampleCycle(mood: RoomMood, cycleTimeSec: number): CycleSample {
  if (mood !== 'auto') {
    return {
      phase: mood,
      weights: {
        morning: mood === 'morning' ? 1 : 0,
        golden: mood === 'golden' ? 1 : 0,
        twilight: mood === 'twilight' ? 1 : 0,
      },
      cycleProgress: mood === 'morning' ? 0.16 : mood === 'golden' ? 0.5 : 0.84,
    };
  }

  // Offset by 0.25 so enabling Auto starts in late morning gliding toward golden hour
  const p = (((cycleTimeSec / AUTO_CYCLE_DURATION_SEC + 0.25) % 1) + 1) % 1;

  // 3 equal thirds: [0..0.333] morning, [0.333..0.666] golden, [0.666..1.0] twilight
  let morning = 0;
  let golden = 0;
  let twilight = 0;

  if (p < 1 / 3) {
    const u = p * 3;
    if (u < 0.25) {
      const b = smoothstep(0, 0.25, u);
      twilight = 1 - b;
      morning = b;
    } else if (u > 0.75) {
      const b = smoothstep(0.75, 1, u);
      morning = 1 - b;
      golden = b;
    } else {
      morning = 1;
    }
  } else if (p < 2 / 3) {
    const u = (p - 1 / 3) * 3;
    if (u < 0.25) {
      const b = smoothstep(0, 0.25, u);
      morning = 1 - b;
      golden = b;
    } else if (u > 0.75) {
      const b = smoothstep(0.75, 1, u);
      golden = 1 - b;
      twilight = b;
    } else {
      golden = 1;
    }
  } else {
    const u = (p - 2 / 3) * 3;
    if (u < 0.25) {
      const b = smoothstep(0, 0.25, u);
      golden = 1 - b;
      twilight = b;
    } else if (u > 0.75) {
      const b = smoothstep(0.75, 1, u);
      twilight = 1 - b;
      morning = b;
    } else {
      twilight = 1;
    }
  }

  const phase: LightingPhase =
    twilight >= morning && twilight >= golden
      ? 'twilight'
      : golden >= morning
        ? 'golden'
        : 'morning';

  return {
    phase,
    weights: { morning, golden, twilight },
    cycleProgress: p,
  };
}

const cM = new THREE.Color();
const cG = new THREE.Color();
const cT = new THREE.Color();

export function blendMoodColor(
  target: THREE.Color,
  key: keyof Pick<
    MoodAtmosphere,
    | 'bg'
    | 'ambient'
    | 'sunColor'
    | 'fillColor'
    | 'sparkleColor'
    | 'skyTop'
    | 'skyHorizon'
    | 'hillFar'
    | 'hillNear'
    | 'cloudTint'
  >,
  weights: CycleSample['weights'],
): THREE.Color {
  cM.set(MOOD_ATMOSPHERE.morning[key]);
  cG.set(MOOD_ATMOSPHERE.golden[key]);
  cT.set(MOOD_ATMOSPHERE.twilight[key]);
  target.setRGB(
    cM.r * weights.morning + cG.r * weights.golden + cT.r * weights.twilight,
    cM.g * weights.morning + cG.g * weights.golden + cT.g * weights.twilight,
    cM.b * weights.morning + cG.b * weights.golden + cT.b * weights.twilight,
  );
  return target;
}

export function blendMoodNumber(
  key: keyof Pick<MoodAtmosphere, 'ambientInt' | 'sunInt' | 'fillInt'>,
  weights: CycleSample['weights'],
): number {
  return (
    MOOD_ATMOSPHERE.morning[key] * weights.morning +
    MOOD_ATMOSPHERE.golden[key] * weights.golden +
    MOOD_ATMOSPHERE.twilight[key] * weights.twilight
  );
}

export function blendSunPos(target: THREE.Vector3, weights: CycleSample['weights']): THREE.Vector3 {
  const m = MOOD_ATMOSPHERE.morning.sunPos;
  const g = MOOD_ATMOSPHERE.golden.sunPos;
  const t = MOOD_ATMOSPHERE.twilight.sunPos;
  target.set(
    m[0] * weights.morning + g[0] * weights.golden + t[0] * weights.twilight,
    m[1] * weights.morning + g[1] * weights.golden + t[1] * weights.twilight,
    m[2] * weights.morning + g[2] * weights.golden + t[2] * weights.twilight,
  );
  return target;
}

class DayNightClock {
  elapsed = 0;
  phase: LightingPhase = 'golden';
  weights: CycleSample['weights'] = { morning: 0, golden: 1, twilight: 0 };
  cycleProgress = 0.5;

  step(rawDt: number, mood: RoomMood, paused: boolean): void {
    const dt = Math.min(rawDt, 0.1);
    if (!paused && mood === 'auto') {
      this.elapsed += dt;
    }
    const target = sampleCycle(mood, this.elapsed);
    this.phase = target.phase;
    this.cycleProgress = target.cycleProgress;

    // Smoothly glide weights so manual mood switches transition gently
    const lerpFactor = Math.min(1, dt * 3.2);
    this.weights.morning += (target.weights.morning - this.weights.morning) * lerpFactor;
    this.weights.golden += (target.weights.golden - this.weights.golden) * lerpFactor;
    this.weights.twilight += (target.weights.twilight - this.weights.twilight) * lerpFactor;

    const sum = this.weights.morning + this.weights.golden + this.weights.twilight;
    if (sum > 0.0001) {
      this.weights.morning /= sum;
      this.weights.golden /= sum;
      this.weights.twilight /= sum;
    }
  }
}

export const dayNightClock = new DayNightClock();

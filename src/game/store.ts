import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  HERB_DEFS,
  KEEPSAKE_DEFS,
  UPGRADE_DEFS,
  getMilestoneBonuses,
  getUpgradeCost,
  type ActiveBlendSnapshot,
  type HerbKind,
  type KeepsakeId,
  type LifetimeStats,
  type LightingPhase,
  type RoomMood,
  type UpgradeId,
} from './types';

export interface TelemetrySnapshot {
  steamPerMin: number;
  rainPerMin: number;
  leavesPerMin: number;
  teaPerSec: number;
  activeSteam: number;
  activeDrops: number;
  activeLeaves: number;
}

export interface AromaProgress {
  currentTotal: number;
  nextTotal: number;
  claimable: number;
  prevThresholdTea: number;
  nextThresholdTea: number;
  teaRemaining: number;
  progress: number;
}

export interface PersistedGameData {
  tea: number;
  lifetimeTea: number;
  totalCupsBrewed: number;
  ceremoniesHeld: number;
  aromaEssence: number;
  aromaSpent: number;
  keepsakes: KeepsakeId[];
  upgrades: Record<UpgradeId, number>;
  stats: LifetimeStats;
  discoveredHerbs: Record<HerbKind, number>;
  mood: RoomMood;
  lastSavedAt: number;
}

interface GameState extends PersistedGameData {
  lightingPhase: LightingPhase;
  soundEnabled: boolean;
  ambienceEnabled: boolean;
  sfxEnabled: boolean;
  ambienceVolume: number;
  sfxVolume: number;
  motionPaused: boolean;
  drawerOpen: boolean;
  purrBoostUntil: number;
  offlineBanner: { seconds: number; earned: number } | null;
  sessionEpoch: number;
  telemetry: TelemetrySnapshot;
  activeBlend: ActiveBlendSnapshot | null;

  addTea: (amount: number, brewedCup?: boolean) => void;
  buyUpgrade: (id: UpgradeId) => boolean;
  buyKeepsake: (id: KeepsakeId) => boolean;
  recordStat: (key: keyof LifetimeStats, delta?: number) => void;
  recordRaindrop: (golden: boolean) => void;
  recordHerbHarvest: (kind: HerbKind) => void;
  setMood: (mood: RoomMood) => void;
  setLightingPhase: (phase: LightingPhase) => void;
  toggleSound: () => void;
  toggleAmbience: () => void;
  toggleSfx: () => void;
  setAmbienceEnabled: (enabled: boolean) => void;
  setSfxEnabled: (enabled: boolean) => void;
  setAmbienceVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  toggleMotionPaused: () => void;
  setDrawerOpen: (open: boolean) => void;
  toggleDrawer: () => void;
  triggerPurrBoost: () => void;
  setTelemetry: (t: TelemetrySnapshot) => void;
  setActiveBlend: (blend: ActiveBlendSnapshot | null) => void;
  dismissOfflineBanner: () => void;
  performCeremony: () => boolean;
  resetSave: () => void;
  applyOfflineProgress: () => void;
  exportSaveString: () => string;
  importSaveString: (raw: string) => { ok: true } | { ok: false; error: string };
}

const clampVolume = (v: number): number => Math.min(1, Math.max(0, v));

const DEFAULT_UPGRADES: Record<UpgradeId, number> = {
  hearth_embers: 0,
  copper_kettle: 0,
  cloud_nursery: 0,
  golden_dew: 0,
  planter_mint: 0,
  planter_jasmine: 0,
  planter_matcha: 0,
  rich_soil: 0,
  porcelain_cups: 0,
  paper_lanterns: 0,
  tea_cat: 0,
};

const DEFAULT_STATS: LifetimeStats = {
  raindropsCaught: 0,
  goldenDropsCaught: 0,
  cloudsBooped: 0,
  kettleStokes: 0,
  catPets: 0,
  herbsHarvested: 0,
  teapotStirs: 0,
};

const DEFAULT_DISCOVERED_HERBS: Record<HerbKind, number> = {
  chamomile: 0,
  mint: 0,
  jasmine: 0,
  matcha: 0,
};

const VALID_MOODS: readonly RoomMood[] = ['morning', 'golden', 'twilight', 'auto'];
const VALID_KEEPSAKES = new Set<string>(KEEPSAKE_DEFS.map((k) => k.id));
const SAVE_PREFIX = 'KAC1:';

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeNonNegNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function safeNonNegInt(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

export function sanitizePersistedData(
  raw: unknown,
  fallbackLastSavedAt = Date.now(),
): PersistedGameData {
  const input = isPlainRecord(raw) ? raw : {};

  const upgrades = { ...DEFAULT_UPGRADES };
  if (isPlainRecord(input.upgrades)) {
    for (const def of UPGRADE_DEFS) {
      const lvl = safeNonNegInt(input.upgrades[def.id], 0);
      upgrades[def.id] = Math.min(def.maxLevel, lvl);
    }
  }

  const stats = { ...DEFAULT_STATS };
  if (isPlainRecord(input.stats)) {
    for (const key of Object.keys(DEFAULT_STATS) as (keyof LifetimeStats)[]) {
      stats[key] = safeNonNegInt(input.stats[key], 0);
    }
  }

  const discoveredHerbs = { ...DEFAULT_DISCOVERED_HERBS };
  if (isPlainRecord(input.discoveredHerbs)) {
    for (const def of HERB_DEFS) {
      discoveredHerbs[def.kind] = safeNonNegInt(input.discoveredHerbs[def.kind], 0);
    }
  }

  const keepsakes: KeepsakeId[] = [];
  if (Array.isArray(input.keepsakes)) {
    for (const item of input.keepsakes) {
      if (
        typeof item === 'string' &&
        VALID_KEEPSAKES.has(item) &&
        !keepsakes.includes(item as KeepsakeId)
      ) {
        keepsakes.push(item as KeepsakeId);
      }
    }
  }

  const aromaEssence = safeNonNegInt(input.aromaEssence, 0);
  const aromaSpent = Math.min(aromaEssence, safeNonNegInt(input.aromaSpent, 0));
  const mood = VALID_MOODS.includes(input.mood as RoomMood) ? (input.mood as RoomMood) : 'golden';

  return {
    tea: safeNonNegNumber(input.tea, 0),
    lifetimeTea: safeNonNegNumber(input.lifetimeTea, 0),
    totalCupsBrewed: safeNonNegInt(input.totalCupsBrewed, 0),
    ceremoniesHeld: safeNonNegInt(input.ceremoniesHeld, 0),
    aromaEssence,
    aromaSpent,
    keepsakes,
    upgrades,
    stats,
    discoveredHerbs,
    mood,
    lastSavedAt: safeNonNegInt(input.lastSavedAt, fallbackLastSavedAt),
  };
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function parseSavePayload(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Paste a save string or JSON payload first.');
  }

  let jsonText = trimmed;
  if (trimmed.startsWith(SAVE_PREFIX)) {
    jsonText = decodeBase64Utf8(trimmed.slice(SAVE_PREFIX.length));
  } else if (!trimmed.startsWith('{')) {
    jsonText = decodeBase64Utf8(trimmed);
  }

  const parsed: unknown = JSON.parse(jsonText);
  if (!isPlainRecord(parsed)) {
    throw new Error('Save data must be an object.');
  }

  // Support versioned envelope { version: 1, data }, Zustand persist { state }, or flat object
  const candidate = isPlainRecord(parsed.data)
    ? parsed.data
    : isPlainRecord(parsed.state)
      ? parsed.state
      : parsed;

  if (
    typeof candidate.tea !== 'number' &&
    typeof candidate.lifetimeTea !== 'number' &&
    !isPlainRecord(candidate.upgrades)
  ) {
    throw new Error('This does not look like a Kettle & Cloud save.');
  }

  return candidate;
}

export function getCeremonyReward(lifetimeTea: number, currentEssence: number): number {
  const totalPossible = Math.floor(Math.sqrt(Math.max(0, lifetimeTea) / 1800));
  return Math.max(0, totalPossible - currentEssence);
}

export function getAvailableAroma(aromaEssence: number, aromaSpent: number): number {
  return Math.max(0, aromaEssence - aromaSpent);
}

export function getNextAromaProgress(lifetimeTea: number, currentEssence: number): AromaProgress {
  const safeLifetime = Math.max(0, lifetimeTea);
  const totalPossible = Math.floor(Math.sqrt(safeLifetime / 1800));
  const nextTotal = Math.max(currentEssence, totalPossible) + 1;
  const prevLevel = nextTotal - 1;
  const prevThresholdTea = 1800 * prevLevel * prevLevel;
  const nextThresholdTea = 1800 * nextTotal * nextTotal;
  const span = Math.max(1, nextThresholdTea - prevThresholdTea);
  const rawProgress = (safeLifetime - prevThresholdTea) / span;

  return {
    currentTotal: totalPossible,
    nextTotal,
    claimable: Math.max(0, totalPossible - currentEssence),
    prevThresholdTea,
    nextThresholdTea,
    teaRemaining: Math.max(0, Math.ceil(nextThresholdTea - safeLifetime)),
    progress: Math.min(1, Math.max(0, rawProgress)),
  };
}

export function getAromaMultiplier(aromaEssence: number): number {
  return 1 + aromaEssence * 0.5;
}

export function estimatePassiveTeaPerSec(
  upgrades: Record<UpgradeId, number>,
  aromaEssence: number,
  milestoneCtx?: {
    stats: LifetimeStats;
    discoveredHerbs: Record<HerbKind, number>;
    ceremoniesHeld: number;
  },
): number {
  const bonuses = milestoneCtx ? getMilestoneBonuses(milestoneCtx) : null;
  const kettleCount = 1 + (upgrades.copper_kettle > 0 ? 1 : 0);
  const steamRate =
    kettleCount * (0.95 * (1 + upgrades.hearth_embers * 0.28) * (bonuses?.steamRateMult ?? 1));
  const cloudCount = 1 + upgrades.cloud_nursery;
  const effectiveRainRate = Math.min(steamRate * 1.45, cloudCount * 1.8);
  const goldenMult = 1 + upgrades.golden_dew * 0.15 * 1.5;

  const unlockedHerbs = HERB_DEFS.filter((h) => !h.unlockUpgrade || upgrades[h.unlockUpgrade] > 0);
  const avgWater = unlockedHerbs.reduce((s, h) => s + h.waterNeeded, 0) / unlockedHerbs.length;
  const avgValue = unlockedHerbs.reduce((s, h) => s + h.baseTeaValue, 0) / unlockedHerbs.length;

  const soilMult = 1 + upgrades.rich_soil * 0.22;
  const cupMult = 1 + upgrades.porcelain_cups * 0.3;
  const lanternMult = upgrades.paper_lanterns > 0 ? 1.25 : 1;
  const catMult = upgrades.tea_cat > 0 ? 1.2 : 1;
  const aromaMult = getAromaMultiplier(aromaEssence);
  const milestoneTeaMult = bonuses?.teaValueMult ?? 1;

  const harvestsPerSec = (effectiveRainRate * goldenMult) / Math.max(2, avgWater);
  return (
    harvestsPerSec *
    avgValue *
    soilMult *
    cupMult *
    lanternMult *
    catMult *
    aromaMult *
    milestoneTeaMult
  );
}

function extractPersistedData(state: GameState): PersistedGameData {
  return {
    tea: state.tea,
    lifetimeTea: state.lifetimeTea,
    totalCupsBrewed: state.totalCupsBrewed,
    ceremoniesHeld: state.ceremoniesHeld,
    aromaEssence: state.aromaEssence,
    aromaSpent: state.aromaSpent,
    keepsakes: state.keepsakes,
    upgrades: state.upgrades,
    stats: state.stats,
    discoveredHerbs: state.discoveredHerbs,
    mood: state.mood,
    lastSavedAt: state.lastSavedAt,
  };
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      tea: 0,
      lifetimeTea: 0,
      totalCupsBrewed: 0,
      ceremoniesHeld: 0,
      aromaEssence: 0,
      aromaSpent: 0,
      keepsakes: [],
      upgrades: { ...DEFAULT_UPGRADES },
      stats: { ...DEFAULT_STATS },
      discoveredHerbs: { ...DEFAULT_DISCOVERED_HERBS },
      mood: 'golden',
      lightingPhase: 'golden',
      soundEnabled: false,
      ambienceEnabled: false,
      sfxEnabled: false,
      ambienceVolume: 0.6,
      sfxVolume: 0.75,
      motionPaused: false,
      drawerOpen: typeof window !== 'undefined' ? window.innerWidth >= 1080 : true,
      purrBoostUntil: 0,
      lastSavedAt: Date.now(),
      offlineBanner: null,
      sessionEpoch: 0,
      telemetry: {
        steamPerMin: 0,
        rainPerMin: 0,
        leavesPerMin: 0,
        teaPerSec: 0,
        activeSteam: 0,
        activeDrops: 0,
        activeLeaves: 0,
      },
      activeBlend: null,

      addTea: (amount, brewedCup = false) =>
        set((state) => ({
          tea: state.tea + amount,
          lifetimeTea: state.lifetimeTea + amount,
          totalCupsBrewed: state.totalCupsBrewed + (brewedCup ? 1 : 0),
          lastSavedAt: Date.now(),
        })),

      buyUpgrade: (id) => {
        const state = get();
        const def = UPGRADE_DEFS.find((u) => u.id === id);
        if (!def) return false;
        const level = state.upgrades[id] ?? 0;
        if (level >= def.maxLevel) return false;
        const cost = getUpgradeCost(def, level);
        if (state.tea < cost) return false;

        set({
          tea: state.tea - cost,
          upgrades: {
            ...state.upgrades,
            [id]: level + 1,
          },
          lastSavedAt: Date.now(),
        });
        return true;
      },

      buyKeepsake: (id) => {
        const state = get();
        const def = KEEPSAKE_DEFS.find((k) => k.id === id);
        if (!def) return false;
        if (state.keepsakes.includes(id)) return false;
        const available = getAvailableAroma(state.aromaEssence, state.aromaSpent);
        if (available < def.cost) return false;

        const nextUpgrades =
          id === 'mint_heirloom' && (state.upgrades.planter_mint ?? 0) === 0
            ? { ...state.upgrades, planter_mint: 1 }
            : state.upgrades;

        set({
          aromaSpent: state.aromaSpent + def.cost,
          keepsakes: [...state.keepsakes, id],
          upgrades: nextUpgrades,
          lastSavedAt: Date.now(),
        });
        return true;
      },

      recordStat: (key, delta = 1) =>
        set((state) => ({
          stats: {
            ...state.stats,
            [key]: state.stats[key] + delta,
          },
        })),

      recordRaindrop: (golden) =>
        set((state) => ({
          stats: {
            ...state.stats,
            raindropsCaught: state.stats.raindropsCaught + 1,
            goldenDropsCaught: state.stats.goldenDropsCaught + (golden ? 1 : 0),
          },
        })),

      recordHerbHarvest: (kind) =>
        set((state) => ({
          stats: {
            ...state.stats,
            herbsHarvested: state.stats.herbsHarvested + 1,
          },
          discoveredHerbs: {
            ...state.discoveredHerbs,
            [kind]: (state.discoveredHerbs[kind] ?? 0) + 1,
          },
        })),

      setMood: (mood) =>
        set((state) => ({
          mood,
          lightingPhase: mood === 'auto' ? state.lightingPhase : mood,
        })),

      setLightingPhase: (lightingPhase) => set({ lightingPhase }),

      toggleSound: () =>
        set((state) => {
          const next = !(state.ambienceEnabled || state.sfxEnabled);
          return {
            soundEnabled: next,
            ambienceEnabled: next,
            sfxEnabled: next,
          };
        }),

      toggleAmbience: () =>
        set((state) => {
          const nextAmbience = !state.ambienceEnabled;
          return {
            ambienceEnabled: nextAmbience,
            ambienceVolume: nextAmbience && state.ambienceVolume <= 0 ? 0.5 : state.ambienceVolume,
            soundEnabled: nextAmbience || state.sfxEnabled,
          };
        }),

      toggleSfx: () =>
        set((state) => {
          const nextSfx = !state.sfxEnabled;
          return {
            sfxEnabled: nextSfx,
            sfxVolume: nextSfx && state.sfxVolume <= 0 ? 0.65 : state.sfxVolume,
            soundEnabled: state.ambienceEnabled || nextSfx,
          };
        }),

      setAmbienceEnabled: (enabled) =>
        set((state) => ({
          ambienceEnabled: enabled,
          ambienceVolume: enabled && state.ambienceVolume <= 0 ? 0.5 : state.ambienceVolume,
          soundEnabled: enabled || state.sfxEnabled,
        })),

      setSfxEnabled: (enabled) =>
        set((state) => ({
          sfxEnabled: enabled,
          sfxVolume: enabled && state.sfxVolume <= 0 ? 0.65 : state.sfxVolume,
          soundEnabled: state.ambienceEnabled || enabled,
        })),

      setAmbienceVolume: (volume) =>
        set({
          ambienceVolume: clampVolume(volume),
        }),

      setSfxVolume: (volume) =>
        set({
          sfxVolume: clampVolume(volume),
        }),

      toggleMotionPaused: () => set((state) => ({ motionPaused: !state.motionPaused })),

      setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

      toggleDrawer: () => set((state) => ({ drawerOpen: !state.drawerOpen })),

      triggerPurrBoost: () => {
        const state = get();
        const bonuses = getMilestoneBonuses({
          stats: state.stats,
          discoveredHerbs: state.discoveredHerbs,
          ceremoniesHeld: state.ceremoniesHeld,
        });
        const durationMs = 12_000 + bonuses.purrDurationBonusSec * 1000;
        set({ purrBoostUntil: Date.now() + durationMs });
      },

      setTelemetry: (telemetry) => set({ telemetry }),

      setActiveBlend: (activeBlend) => set({ activeBlend }),

      dismissOfflineBanner: () => set({ offlineBanner: null }),

      performCeremony: () => {
        const state = get();
        const gain = getCeremonyReward(state.lifetimeTea, state.aromaEssence);
        if (gain <= 0) return false;

        const hasMintHeirloom = state.keepsakes.includes('mint_heirloom');
        const hasKettleMemory = state.keepsakes.includes('gentle_kettle_memory');

        set({
          tea: hasKettleMemory ? 100 : 0,
          upgrades: {
            ...DEFAULT_UPGRADES,
            ...(hasMintHeirloom ? { planter_mint: 1 } : {}),
          },
          ceremoniesHeld: state.ceremoniesHeld + 1,
          aromaEssence: state.aromaEssence + gain,
          purrBoostUntil: 0,
          activeBlend: null,
          sessionEpoch: state.sessionEpoch + 1,
          lastSavedAt: Date.now(),
        });
        return true;
      },

      resetSave: () =>
        set((state) => ({
          tea: 0,
          lifetimeTea: 0,
          totalCupsBrewed: 0,
          ceremoniesHeld: 0,
          aromaEssence: 0,
          aromaSpent: 0,
          keepsakes: [],
          upgrades: { ...DEFAULT_UPGRADES },
          stats: { ...DEFAULT_STATS },
          discoveredHerbs: { ...DEFAULT_DISCOVERED_HERBS },
          mood: 'golden',
          lightingPhase: 'golden',
          purrBoostUntil: 0,
          activeBlend: null,
          lastSavedAt: Date.now(),
          offlineBanner: null,
          sessionEpoch: state.sessionEpoch + 1,
        })),

      applyOfflineProgress: () => {
        const state = get();
        const now = Date.now();
        const hasDeepRest = state.keepsakes.includes('deep_steep_rest');
        const maxOfflineSec = hasDeepRest ? 57_600 : 28_800;
        const efficiency = hasDeepRest ? 0.9 : 0.75;

        const elapsedSec = Math.min(maxOfflineSec, Math.floor((now - state.lastSavedAt) / 1000));
        if (elapsedSec < 20) {
          set({ lastSavedAt: now });
          return;
        }
        const rate = estimatePassiveTeaPerSec(state.upgrades, state.aromaEssence, {
          stats: state.stats,
          discoveredHerbs: state.discoveredHerbs,
          ceremoniesHeld: state.ceremoniesHeld,
        });
        const earned = Math.round(rate * elapsedSec * efficiency);
        if (earned > 0) {
          set({
            tea: state.tea + earned,
            lifetimeTea: state.lifetimeTea + earned,
            lastSavedAt: now,
            offlineBanner: { seconds: elapsedSec, earned },
          });
        } else {
          set({ lastSavedAt: now });
        }
      },

      exportSaveString: () => {
        const payload = {
          version: 1,
          data: extractPersistedData(get()),
        };
        return `${SAVE_PREFIX}${encodeUtf8Base64(JSON.stringify(payload))}`;
      },

      importSaveString: (raw) => {
        try {
          const parsed = parseSavePayload(raw);
          const sanitized = sanitizePersistedData(parsed, Date.now());
          set((state) => ({
            ...sanitized,
            lastSavedAt: Date.now(),
            purrBoostUntil: 0,
            offlineBanner: null,
            sessionEpoch: state.sessionEpoch + 1,
          }));
          return { ok: true };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Invalid save string.';
          return { ok: false, error: msg || 'Invalid save string.' };
        }
      },
    }),
    {
      name: 'kettle-and-cloud-save-v1',
      partialize: (state) => ({
        ...extractPersistedData(state),
        soundEnabled: state.soundEnabled,
        ambienceEnabled: state.ambienceEnabled,
        sfxEnabled: state.sfxEnabled,
        ambienceVolume: state.ambienceVolume,
        sfxVolume: state.sfxVolume,
      }),
      merge: (persistedState, currentState) => {
        const sanitized = sanitizePersistedData(persistedState, currentState.lastSavedAt);
        const persisted = (persistedState as Partial<GameState> | undefined) ?? {};
        const legacySound =
          typeof persisted.soundEnabled === 'boolean' ? persisted.soundEnabled : undefined;
        const ambienceEnabled =
          typeof persisted.ambienceEnabled === 'boolean'
            ? persisted.ambienceEnabled
            : (legacySound ?? currentState.ambienceEnabled);
        const sfxEnabled =
          typeof persisted.sfxEnabled === 'boolean'
            ? persisted.sfxEnabled
            : (legacySound ?? currentState.sfxEnabled);
        const ambienceVolume =
          typeof persisted.ambienceVolume === 'number' && Number.isFinite(persisted.ambienceVolume)
            ? clampVolume(persisted.ambienceVolume)
            : currentState.ambienceVolume;
        const sfxVolume =
          typeof persisted.sfxVolume === 'number' && Number.isFinite(persisted.sfxVolume)
            ? clampVolume(persisted.sfxVolume)
            : currentState.sfxVolume;

        return {
          ...currentState,
          ...sanitized,
          ambienceEnabled,
          sfxEnabled,
          ambienceVolume,
          sfxVolume,
          soundEnabled: ambienceEnabled || sfxEnabled,
        };
      },
    },
  ),
);

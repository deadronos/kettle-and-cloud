import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { HERB_DEFS, UPGRADE_DEFS, getUpgradeCost, type RoomMood, type UpgradeId } from './types';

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

interface GameState {
  tea: number;
  lifetimeTea: number;
  totalCupsBrewed: number;
  ceremoniesHeld: number;
  aromaEssence: number;
  upgrades: Record<UpgradeId, number>;
  mood: RoomMood;
  soundEnabled: boolean;
  ambienceEnabled: boolean;
  sfxEnabled: boolean;
  ambienceVolume: number;
  sfxVolume: number;
  motionPaused: boolean;
  drawerOpen: boolean;
  purrBoostUntil: number;
  lastSavedAt: number;
  offlineBanner: { seconds: number; earned: number } | null;
  telemetry: TelemetrySnapshot;

  addTea: (amount: number, brewedCup?: boolean) => void;
  buyUpgrade: (id: UpgradeId) => boolean;
  setMood: (mood: RoomMood) => void;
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
  dismissOfflineBanner: () => void;
  performCeremony: () => boolean;
  resetSave: () => void;
  applyOfflineProgress: () => void;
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

export function getCeremonyReward(lifetimeTea: number, currentEssence: number): number {
  const totalPossible = Math.floor(Math.sqrt(Math.max(0, lifetimeTea) / 1800));
  return Math.max(0, totalPossible - currentEssence);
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
): number {
  const kettleCount = 1 + (upgrades.copper_kettle > 0 ? 1 : 0);
  const steamRate = kettleCount * (0.95 * (1 + upgrades.hearth_embers * 0.28));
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

  const harvestsPerSec = (effectiveRainRate * goldenMult) / Math.max(2, avgWater);
  return harvestsPerSec * avgValue * soilMult * cupMult * lanternMult * catMult * aromaMult;
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      tea: 0,
      lifetimeTea: 0,
      totalCupsBrewed: 0,
      ceremoniesHeld: 0,
      aromaEssence: 0,
      upgrades: { ...DEFAULT_UPGRADES },
      mood: 'golden',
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
      telemetry: {
        steamPerMin: 0,
        rainPerMin: 0,
        leavesPerMin: 0,
        teaPerSec: 0,
        activeSteam: 0,
        activeDrops: 0,
        activeLeaves: 0,
      },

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

      setMood: (mood) => set({ mood }),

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

      triggerPurrBoost: () => set({ purrBoostUntil: Date.now() + 12_000 }),

      setTelemetry: (telemetry) => set({ telemetry }),

      dismissOfflineBanner: () => set({ offlineBanner: null }),

      performCeremony: () => {
        const state = get();
        const gain = getCeremonyReward(state.lifetimeTea, state.aromaEssence);
        if (gain <= 0) return false;
        set({
          tea: 0,
          upgrades: { ...DEFAULT_UPGRADES },
          ceremoniesHeld: state.ceremoniesHeld + 1,
          aromaEssence: state.aromaEssence + gain,
          purrBoostUntil: 0,
          lastSavedAt: Date.now(),
        });
        return true;
      },

      resetSave: () =>
        set({
          tea: 0,
          lifetimeTea: 0,
          totalCupsBrewed: 0,
          ceremoniesHeld: 0,
          aromaEssence: 0,
          upgrades: { ...DEFAULT_UPGRADES },
          mood: 'golden',
          purrBoostUntil: 0,
          lastSavedAt: Date.now(),
          offlineBanner: null,
        }),

      applyOfflineProgress: () => {
        const state = get();
        const now = Date.now();
        const elapsedSec = Math.min(28_800, Math.floor((now - state.lastSavedAt) / 1000));
        if (elapsedSec < 20) {
          set({ lastSavedAt: now });
          return;
        }
        const rate = estimatePassiveTeaPerSec(state.upgrades, state.aromaEssence);
        const earned = Math.round(rate * elapsedSec * 0.75);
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
    }),
    {
      name: 'kettle-and-cloud-save-v1',
      partialize: (state) => ({
        tea: state.tea,
        lifetimeTea: state.lifetimeTea,
        totalCupsBrewed: state.totalCupsBrewed,
        ceremoniesHeld: state.ceremoniesHeld,
        aromaEssence: state.aromaEssence,
        upgrades: state.upgrades,
        mood: state.mood,
        soundEnabled: state.soundEnabled,
        ambienceEnabled: state.ambienceEnabled,
        sfxEnabled: state.sfxEnabled,
        ambienceVolume: state.ambienceVolume,
        sfxVolume: state.sfxVolume,
        lastSavedAt: state.lastSavedAt,
      }),
      merge: (persistedState, currentState) => {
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
          ...persisted,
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

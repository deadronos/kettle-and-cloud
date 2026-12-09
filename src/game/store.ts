import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  HERB_DEFS,
  UPGRADE_DEFS,
  getUpgradeCost,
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

interface GameState {
  tea: number;
  lifetimeTea: number;
  totalCupsBrewed: number;
  ceremoniesHeld: number;
  aromaEssence: number;
  upgrades: Record<UpgradeId, number>;
  mood: RoomMood;
  lightingPhase: LightingPhase;
  soundEnabled: boolean;
  motionPaused: boolean;
  purrBoostUntil: number;
  lastSavedAt: number;
  offlineBanner: { seconds: number; earned: number } | null;
  telemetry: TelemetrySnapshot;

  addTea: (amount: number, brewedCup?: boolean) => void;
  buyUpgrade: (id: UpgradeId) => boolean;
  setMood: (mood: RoomMood) => void;
  setLightingPhase: (phase: LightingPhase) => void;
  toggleSound: () => void;
  toggleMotionPaused: () => void;
  triggerPurrBoost: () => void;
  setTelemetry: (t: TelemetrySnapshot) => void;
  dismissOfflineBanner: () => void;
  performCeremony: () => boolean;
  resetSave: () => void;
  applyOfflineProgress: () => void;
}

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
  const totalPossible = Math.floor(Math.sqrt(lifetimeTea / 1800));
  return Math.max(0, totalPossible - currentEssence);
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
      lightingPhase: 'golden',
      soundEnabled: false,
      motionPaused: false,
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

      setMood: (mood) =>
        set((state) => ({
          mood,
          lightingPhase: mood === 'auto' ? state.lightingPhase : mood,
        })),

      setLightingPhase: (lightingPhase) => set({ lightingPhase }),

      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),

      toggleMotionPaused: () => set((state) => ({ motionPaused: !state.motionPaused })),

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
          lightingPhase: 'golden',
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
        lastSavedAt: state.lastSavedAt,
      }),
    },
  ),
);

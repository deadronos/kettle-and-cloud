import { getAromaMultiplier, useGameStore } from './store';
import {
  HERB_DEFS,
  HERB_INFUSION_COLORS,
  ROOM_POSITIONS,
  getCloudWeatherTier,
  getMilestoneBonuses,
  resolveTeaBlend,
  type ActiveBlendSnapshot,
  type HerbKind,
  type TeaBlendDef,
} from './types';
import { playCatPurr, playKettleStoke, playRainPlink, playTeaChime } from './audio';

export interface SteamWisp {
  id: number;
  x: number;
  y: number;
  z: number;
  startX: number;
  startY: number;
  startZ: number;
  targetCloudIdx: number;
  progress: number;
  speed: number;
  swirlPhase: number;
  swirlAmp: number;
  size: number;
  golden: boolean;
}

export interface CloudEntity {
  index: number;
  x: number;
  y: number;
  z: number;
  orbitPhase: number;
  orbitSpeed: number;
  moisture: number;
  maxMoisture: number;
  rainCooldown: number;
  boopPulse: number;
  scalePulse: number;
}

export interface RaindropEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  targetSlot: number;
  golden: boolean;
}

export interface HerbSlotState {
  slotIndex: number;
  kind: HerbKind;
  growth: number; // 0..1
  swayPulse: number;
  waterGlow: number;
}

export interface FloatingLeaf {
  id: number;
  kind: HerbKind;
  color: string;
  startX: number;
  startY: number;
  startZ: number;
  ctrlX: number;
  ctrlY: number;
  ctrlZ: number;
  endX: number;
  endY: number;
  endZ: number;
  progress: number;
  speed: number;
  spinPhase: number;
  teaValue: number;
  golden: boolean;
}

export interface SerenityMote {
  id: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
  value: number;
  color: string;
}

export interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  createdAt: number;
}

export interface AromaPuff {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: string;
}

export interface TeacupState {
  fillLevel: number;
  drainTimer: number;
}

export interface PourCycleState {
  active: boolean;
  cupIndex: number;
  progress: number;
  duration: number;
  pendingTea: number;
  golden: boolean;
  payoutAwarded: boolean;
  liquidColor: string;
}

interface SteepStamp {
  kind: HerbKind;
  time: number;
}

interface EventStamp {
  time: number;
  amount: number;
}

export class TeaRoomFlowEngine {
  steamWisps: SteamWisp[] = [];
  clouds: CloudEntity[] = [];
  raindrops: RaindropEntity[] = [];
  herbs: HerbSlotState[] = [];
  leaves: FloatingLeaf[] = [];
  motes: SerenityMote[] = [];
  popups: FloatingPopup[] = [];
  aromaPuffs: AromaPuff[] = [];

  kettleMainPulse = 0;
  kettleCopperPulse = 0;
  teapotSteepPulse = 0;
  teapotPourTimer = 0;
  activePourCupIdx = 0;
  catPurrPulse = 0;
  windChimePulse = 0;

  currentLiquidColor = '#e59a2d';
  currentSteamTint = '#fbf7ef';
  activeBlend: TeaBlendDef | null = null;
  activeBlendRemaining = 0;
  windBiasX = 0;
  weatherTier = 1;

  cups: TeacupState[] = [
    { fillLevel: 0.12, drainTimer: 0 },
    { fillLevel: 0.12, drainTimer: 0 },
    { fillLevel: 0.12, drainTimer: 0 },
  ];

  pourState: PourCycleState = {
    active: false,
    cupIndex: 0,
    progress: 0,
    duration: 1.35,
    pendingTea: 0,
    golden: false,
    payoutAwarded: false,
    liquidColor: '#e59a2d',
  };

  private nextId = 1;
  private boilAccumMain = 0;
  private boilAccumCopper = 0;
  private simTime = 0;
  private telemetryTimer = 0;
  private popupListeners = new Set<() => void>();
  private popupSnapshot: readonly FloatingPopup[] = [];
  private lastSessionEpoch = 0;

  private recentSteeps: SteepStamp[] = [];
  private lastSingleHerb: HerbKind | null = null;

  private steamEvents: EventStamp[] = [];
  private rainEvents: EventStamp[] = [];
  private leafEvents: EventStamp[] = [];
  private teaEvents: EventStamp[] = [];

  constructor() {
    for (let i = 0; i < 4; i++) {
      this.clouds.push({
        index: i,
        x: -1.1 + i * 0.78,
        y: 2.52 + (i % 2) * 0.14,
        z: -0.95 + (i % 2) * 0.35,
        orbitPhase: i * 1.65,
        orbitSpeed: 0.22 + i * 0.03,
        moisture: i === 0 ? 1.5 : 0.4,
        maxMoisture: 5,
        rainCooldown: 0.4 + i * 0.25,
        boopPulse: 0,
        scalePulse: 0,
      });
    }

    for (const def of HERB_DEFS) {
      this.herbs.push({
        slotIndex: def.slotIndex,
        kind: def.kind,
        growth: def.slotIndex === 0 ? 0.55 : 0.25,
        swayPulse: 0,
        waterGlow: 0,
      });
    }
  }

  private getUnlockedSlots(): number[] {
    const { upgrades } = useGameStore.getState();
    const slots: number[] = [];
    for (const def of HERB_DEFS) {
      if (!def.unlockUpgrade || upgrades[def.unlockUpgrade] > 0) {
        slots.push(def.slotIndex);
      }
    }
    return slots;
  }

  private getActiveCloudCount(): number {
    const { upgrades } = useGameStore.getState();
    return Math.min(4, 1 + upgrades.cloud_nursery);
  }

  private getSpeedMultiplier(): number {
    const state = useGameStore.getState();
    let mult = 1;
    if (state.purrBoostUntil > Date.now()) {
      mult *= 1.5;
    }
    return mult;
  }

  private buildBlendSnapshot(): ActiveBlendSnapshot | null {
    if (!this.activeBlend || this.activeBlendRemaining <= 0) return null;
    return {
      id: this.activeBlend.id,
      name: this.activeBlend.name,
      liquidColor: this.activeBlend.liquidColor,
      steamTint: this.activeBlend.steamTint,
      buffLabel: this.activeBlend.buffLabel,
      remainingSec: Math.ceil(this.activeBlendRemaining),
      durationSec: this.activeBlend.durationSec,
    };
  }

  private recordHerbSteep(kind: HerbKind): void {
    const windowSec = 24;
    this.recentSteeps.push({ kind, time: this.simTime });
    this.recentSteeps = this.recentSteeps
      .filter((s) => this.simTime - s.time <= windowSec)
      .slice(-12);
    this.lastSingleHerb = kind;

    const resolved = resolveTeaBlend(this.recentSteeps.map((s) => s.kind));
    if (resolved) {
      this.activeBlend = resolved;
      this.activeBlendRemaining = resolved.durationSec;
      this.currentLiquidColor = resolved.liquidColor;
      this.currentSteamTint = resolved.steamTint;
      useGameStore.getState().setActiveBlend(this.buildBlendSnapshot());
    } else if (!this.activeBlend) {
      const herbTint = HERB_INFUSION_COLORS[kind];
      this.currentLiquidColor = herbTint.liquid;
      this.currentSteamTint = herbTint.steam;
    }
  }

  private startOrAccumulatePour(
    teaValue: number,
    golden: boolean,
    liquidColor: string,
    cupCount: number,
  ): void {
    if (!this.pourState.active) {
      this.activePourCupIdx = (this.activePourCupIdx + 1) % cupCount;
      this.pourState = {
        active: true,
        cupIndex: this.activePourCupIdx,
        progress: 0,
        duration: 1.35,
        pendingTea: teaValue,
        golden,
        payoutAwarded: false,
        liquidColor,
      };
    } else if (!this.pourState.payoutAwarded) {
      this.pourState.pendingTea += teaValue;
      this.pourState.golden = this.pourState.golden || golden;
      this.pourState.liquidColor = liquidColor;
    } else {
      this.activePourCupIdx = (this.activePourCupIdx + 1) % cupCount;
      this.pourState = {
        active: true,
        cupIndex: this.activePourCupIdx,
        progress: 0,
        duration: 1.35,
        pendingTea: teaValue,
        golden,
        payoutAwarded: false,
        liquidColor,
      };
    }
  }

  private spawnAromaPuff(x: number, y: number, z: number, color: string, count = 4): void {
    for (let i = 0; i < count; i++) {
      if (this.aromaPuffs.length >= 24) break;
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      this.aromaPuffs.push({
        id: this.nextId++,
        x: x + (Math.random() - 0.5) * 0.08,
        y,
        z: z + (Math.random() - 0.5) * 0.08,
        vx: Math.cos(angle) * 0.08,
        vy: 0.34 + Math.random() * 0.16,
        vz: Math.sin(angle) * 0.08,
        life: 0,
        maxLife: 1.15 + Math.random() * 0.35,
        scale: 0.045 + Math.random() * 0.025,
        color,
      });
    }
  }

  private resetTransientState(): void {
    this.recentSteeps = [];
    this.lastSingleHerb = null;
    this.activeBlend = null;
    this.activeBlendRemaining = 0;
    this.currentLiquidColor = '#e59a2d';
    this.currentSteamTint = '#fbf7ef';
    this.pourState.active = false;
    this.pourState.pendingTea = 0;
    this.pourState.payoutAwarded = false;
    this.teapotPourTimer = 0;
    this.aromaPuffs = [];
    for (const cup of this.cups) {
      cup.fillLevel = 0.12;
      cup.drainTimer = 0;
    }
    useGameStore.getState().setActiveBlend(null);
  }

  private computeHerbTeaValue(slotIndex: number, goldenBonus: boolean): number {
    const state = useGameStore.getState();
    const def = HERB_DEFS[slotIndex];
    const soilMult = 1 + state.upgrades.rich_soil * 0.22;
    const cupMult = 1 + state.upgrades.porcelain_cups * 0.3;
    const lanternMult = state.upgrades.paper_lanterns > 0 ? 1.25 : 1;
    const catMult = state.upgrades.tea_cat > 0 ? 1.2 : 1;
    const aromaMult = getAromaMultiplier(state.aromaEssence);
    const milestoneMult = getMilestoneBonuses({
      stats: state.stats,
      discoveredHerbs: state.discoveredHerbs,
      ceremoniesHeld: state.ceremoniesHeld,
    }).teaValueMult;
    const goldMult = goldenBonus ? 1.75 : 1;
    return Math.max(
      1,
      Math.round(
        def.baseTeaValue *
          soilMult *
          cupMult *
          lanternMult *
          catMult *
          aromaMult *
          milestoneMult *
          goldMult,
      ),
    );
  }

  spawnSteam(fromCopper: boolean, count = 1): void {
    const activeClouds = this.getActiveCloudCount();
    const spout = fromCopper ? ROOM_POSITIONS.kettleCopperSpout : ROOM_POSITIONS.kettleMainSpout;
    const { ceremoniesHeld } = useGameStore.getState();

    for (let i = 0; i < count; i++) {
      if (this.steamWisps.length >= 48) break;
      // Aim for the cloud with the lowest moisture so clouds balance naturally
      let targetIdx = 0;
      let lowest = Infinity;
      for (let c = 0; c < activeClouds; c++) {
        const m = this.clouds[c].moisture;
        if (m < lowest) {
          lowest = m;
          targetIdx = c;
        }
      }
      this.steamWisps.push({
        id: this.nextId++,
        x: spout[0],
        y: spout[1],
        z: spout[2],
        startX: spout[0] + (Math.random() - 0.5) * 0.08,
        startY: spout[1] + (Math.random() - 0.5) * 0.04,
        startZ: spout[2] + (Math.random() - 0.5) * 0.08,
        targetCloudIdx: targetIdx,
        progress: 0,
        speed: 0.44 + Math.random() * 0.16,
        swirlPhase: Math.random() * Math.PI * 2,
        swirlAmp: 0.12 + Math.random() * 0.1,
        size: 0.08 + Math.random() * 0.05,
        golden: ceremoniesHeld > 0 && Math.random() < 0.35,
      });
      this.steamEvents.push({ time: this.simTime, amount: 1 });
    }
  }

  subscribePopups = (listener: () => void): (() => void) => {
    this.popupListeners.add(listener);
    return () => {
      this.popupListeners.delete(listener);
    };
  };

  getPopupsSnapshot = (): readonly FloatingPopup[] => this.popupSnapshot;

  private notifyPopups(): void {
    this.popupSnapshot = [...this.popups];
    for (const listener of this.popupListeners) {
      listener();
    }
  }

  spawnPopup(x: number, y: number, z: number, text: string, color: string): void {
    if (this.popups.length >= 12) {
      this.popups.shift();
    }
    this.popups.push({
      id: this.nextId++,
      x: x + (Math.random() - 0.5) * 0.08,
      y,
      z: z + (Math.random() - 0.5) * 0.08,
      text,
      color,
      createdAt: Date.now(),
    });
    this.notifyPopups();
  }

  pruneExpiredPopups(): void {
    if (this.popups.length === 0) return;
    const cutoff = Date.now() - 1400;
    const next = this.popups.filter((p) => p.createdAt > cutoff);
    if (next.length !== this.popups.length) {
      this.popups = next;
      this.notifyPopups();
    }
  }

  stokeKettle(isCopper: boolean): void {
    if (isCopper) {
      this.kettleCopperPulse = 1;
    } else {
      this.kettleMainPulse = 1;
    }
    this.spawnSteam(isCopper, 4);
    const spout = isCopper ? ROOM_POSITIONS.kettleCopperSpout : ROOM_POSITIONS.kettleMainSpout;
    this.spawnPopup(spout[0], spout[1] + 0.14, spout[2], '+4 Steam', '#ffd99e');
    useGameStore.getState().recordStat('kettleStokes');
    playKettleStoke();
  }

  boopCloud(cloudIndex: number): void {
    const cloud = this.clouds[cloudIndex];
    if (!cloud) return;
    cloud.boopPulse = 1;
    cloud.moisture = Math.min(cloud.maxMoisture, cloud.moisture + 1.2);
    this.releaseRaindrop(cloud, 3);
    this.spawnPopup(cloud.x, cloud.y + 0.34, cloud.z, '+3 Dew', '#8fd6ff');
    useGameStore.getState().recordStat('cloudsBooped');
  }

  rustleHerb(slotIndex: number): void {
    const herb = this.herbs[slotIndex];
    const def = HERB_DEFS[slotIndex];
    if (!herb || !def) return;
    herb.swayPulse = 1;
    herb.growth = Math.min(1, herb.growth + 0.18);
    if (herb.growth >= 1) {
      this.harvestHerb(slotIndex, false);
      this.spawnPopup(
        def.position[0],
        def.position[1] + 0.72,
        def.position[2],
        '+Harvest!',
        '#ffe17d',
      );
    } else {
      this.spawnPopup(
        def.position[0],
        def.position[1] + 0.68,
        def.position[2],
        '+Bloom',
        '#9de59c',
      );
    }
  }

  stirTeapot(): void {
    this.teapotSteepPulse = 1;
    const state = useGameStore.getState();
    const bonus = Math.max(2, Math.round(3 * getAromaMultiplier(state.aromaEssence)));
    state.addTea(bonus, false);
    this.spawnAromaPuff(
      ROOM_POSITIONS.teapot[0],
      ROOM_POSITIONS.teapot[1] + 0.45,
      ROOM_POSITIONS.teapot[2],
      this.currentSteamTint,
      3,
    );
    state.recordStat('teapotStirs');
    this.spawnMote(
      ROOM_POSITIONS.teapot[0],
      ROOM_POSITIONS.teapot[1] + 0.55,
      ROOM_POSITIONS.teapot[2],
      bonus,
      '#f6c453',
    );
    this.spawnPopup(
      ROOM_POSITIONS.teapot[0],
      ROOM_POSITIONS.teapot[1] + 0.65,
      ROOM_POSITIONS.teapot[2],
      `+${bonus} Tea`,
      '#ffd166',
    );
    playTeaChime();
  }

  petTeaCat(pos: [number, number, number] = ROOM_POSITIONS.teaCat): void {
    this.catPurrPulse = 1;
    const state = useGameStore.getState();
    state.triggerPurrBoost();
    state.recordStat('catPets');
    this.spawnMote(pos[0], pos[1] + 0.52, pos[2], 0, '#f59e9e');
    this.spawnPopup(pos[0], pos[1] + 0.58, pos[2], '+Purr 1.5x', '#ffb2b2');
    playCatPurr();
  }

  chimeWindBell(): void {
    this.windChimePulse = 1;
    this.spawnPopup(
      ROOM_POSITIONS.windChime[0],
      ROOM_POSITIONS.windChime[1] - 0.35,
      ROOM_POSITIONS.windChime[2],
      '~Chime~',
      '#d5f2ee',
    );
    playTeaChime();
  }

  private releaseRaindrop(cloud: CloudEntity, count = 1): void {
    const unlocked = this.getUnlockedSlots();
    const { upgrades } = useGameStore.getState();
    const blendGoldBonus = this.activeBlend?.goldenChanceBonus ?? 0;
    const goldenChance = Math.min(0.95, upgrades.golden_dew * 0.15 + blendGoldBonus);

    for (let i = 0; i < count; i++) {
      if (this.raindrops.length >= 64) break;
      // Pick closest unlocked planter horizontally, shifted by indoor wind current
      const windTargetX = cloud.x + this.windBiasX * 1.35;
      let bestSlot = unlocked[0];
      let bestDist = Infinity;
      for (const s of unlocked) {
        const px = HERB_DEFS[s].position[0];
        const d = Math.abs(windTargetX - px) + Math.random() * 0.55;
        if (d < bestDist) {
          bestDist = d;
          bestSlot = s;
        }
      }
      const targetPos = HERB_DEFS[bestSlot].position;
      this.raindrops.push({
        id: this.nextId++,
        x: cloud.x + (targetPos[0] - cloud.x) * 0.35 + (Math.random() - 0.5) * 0.25,
        y: cloud.y - 0.26,
        z: cloud.z + (targetPos[2] - cloud.z) * 0.35 + (Math.random() - 0.5) * 0.18,
        vx: this.windBiasX * 0.55,
        vy: -1.1 - Math.random() * 0.4,
        targetSlot: bestSlot,
        golden: Math.random() < goldenChance,
      });
      this.rainEvents.push({ time: this.simTime, amount: 1 });
    }
  }

  private harvestHerb(slotIndex: number, golden: boolean): void {
    const herb = this.herbs[slotIndex];
    const def = HERB_DEFS[slotIndex];
    herb.growth = 0.22;
    herb.swayPulse = 1;
    useGameStore.getState().recordHerbHarvest(def.kind);

    if (this.leaves.length >= 36) {
      // Still credit directly if visually capped
      this.recordHerbSteep(def.kind);
      const steepMult = this.activeBlend?.steepMultiplier ?? 1;
      const val = Math.max(1, Math.round(this.computeHerbTeaValue(slotIndex, golden) * steepMult));
      useGameStore.getState().addTea(val, true);
      return;
    }

    const sx = def.position[0] + (Math.random() - 0.5) * 0.16;
    const sy = def.position[1] + 0.62;
    const sz = def.position[2] + (Math.random() - 0.5) * 0.12;
    const ex = ROOM_POSITIONS.teapotLid[0];
    const ey = ROOM_POSITIONS.teapotLid[1] + 0.05;
    const ez = ROOM_POSITIONS.teapotLid[2];

    this.leaves.push({
      id: this.nextId++,
      kind: def.kind,
      color: golden ? '#f8d866' : def.leafColor,
      startX: sx,
      startY: sy,
      startZ: sz,
      ctrlX: (sx + ex) * 0.5 + (Math.random() - 0.5) * 0.5,
      ctrlY: Math.max(sy, ey) + 0.72 + Math.random() * 0.25,
      ctrlZ: (sz + ez) * 0.5 - 0.25,
      endX: ex,
      endY: ey,
      endZ: ez,
      progress: 0,
      speed: 0.55 + Math.random() * 0.15,
      spinPhase: Math.random() * Math.PI * 2,
      teaValue: this.computeHerbTeaValue(slotIndex, golden),
      golden,
    });
    this.leafEvents.push({ time: this.simTime, amount: 1 });
  }

  private spawnMote(x: number, y: number, z: number, value: number, color: string): void {
    if (this.motes.length >= 32) return;
    this.motes.push({
      id: this.nextId++,
      x: x + (Math.random() - 0.5) * 0.14,
      y,
      z: z + (Math.random() - 0.5) * 0.14,
      vy: 0.42 + Math.random() * 0.16,
      life: 0,
      maxLife: 1.55,
      value,
      color,
    });
  }

  step(rawDt: number): void {
    const state = useGameStore.getState();
    if (state.sessionEpoch !== this.lastSessionEpoch) {
      this.lastSessionEpoch = state.sessionEpoch;
      this.resetTransientState();
    }

    const dt = Math.min(rawDt, 0.1);
    const speedMult = this.getSpeedMultiplier();
    const simDt = dt * speedMult;
    this.simTime += dt;

    const milestoneBonuses = getMilestoneBonuses({
      stats: state.stats,
      discoveredHerbs: state.discoveredHerbs,
      ceremoniesHeld: state.ceremoniesHeld,
    });

    // Weather tier & subtle oscillating indoor wind current
    this.weatherTier = getCloudWeatherTier(state.upgrades.cloud_nursery, state.upgrades.golden_dew);
    const windAmp = 0.16 + (this.weatherTier - 1) * 0.12;
    this.windBiasX = Math.sin(this.simTime * 0.24) * windAmp;

    // Active blend buff timer
    if (this.activeBlend) {
      this.activeBlendRemaining = Math.max(0, this.activeBlendRemaining - dt);
      if (this.activeBlendRemaining <= 0) {
        this.activeBlend = null;
        if (this.lastSingleHerb) {
          const herbTint = HERB_INFUSION_COLORS[this.lastSingleHerb];
          this.currentLiquidColor = herbTint.liquid;
          this.currentSteamTint = herbTint.steam;
        } else {
          this.currentLiquidColor = '#e59a2d';
          this.currentSteamTint = '#fbf7ef';
        }
        state.setActiveBlend(null);
      }
    }

    // Decay visual pulses
    this.kettleMainPulse = Math.max(0, this.kettleMainPulse - dt * 2.2);
    this.kettleCopperPulse = Math.max(0, this.kettleCopperPulse - dt * 2.2);
    this.teapotSteepPulse = Math.max(0, this.teapotSteepPulse - dt * 1.8);
    this.catPurrPulse = Math.max(0, this.catPurrPulse - dt * 1.5);
    this.windChimePulse = Math.max(0, this.windChimePulse - dt * 1.2);
    this.pruneExpiredPopups();

    // 1. Kettles boil & emit steam wisps
    const boilRate =
      0.95 * (1 + state.upgrades.hearth_embers * 0.28) * milestoneBonuses.steamRateMult;
    this.boilAccumMain += simDt * boilRate;
    while (this.boilAccumMain >= 1) {
      this.boilAccumMain -= 1;
      this.spawnSteam(false, 1);
    }

    if (state.upgrades.copper_kettle > 0) {
      this.boilAccumCopper += simDt * boilRate * 1.1;
      while (this.boilAccumCopper >= 1) {
        this.boilAccumCopper -= 1;
        this.spawnSteam(true, 1);
      }
    }

    // 2. Clouds drift gently above the herb bench and condense/rain
    const activeClouds = this.getActiveCloudCount();
    const unlockedSlots = this.getUnlockedSlots();
    const minHerbX = HERB_DEFS[unlockedSlots[0]].position[0];
    const maxHerbX = HERB_DEFS[unlockedSlots[unlockedSlots.length - 1]].position[0];
    const spanCenterX = (minHerbX + maxHerbX) * 0.5;
    const spanHalfX = Math.max(0.55, (maxHerbX - minHerbX) * 0.55);

    const cloudDriftMult = this.activeBlend?.cloudDriftMultiplier ?? 1;

    for (let i = 0; i < activeClouds; i++) {
      const c = this.clouds[i];
      c.orbitPhase += simDt * c.orbitSpeed * cloudDriftMult;
      c.boopPulse = Math.max(0, c.boopPulse - dt * 2.4);
      c.scalePulse = Math.max(0, c.scalePulse - dt * 2.5);

      const targetX =
        spanCenterX + Math.sin(c.orbitPhase + i * 1.5) * spanHalfX + this.windBiasX * 0.28;
      const targetZ = -1.25 + Math.cos(c.orbitPhase * 0.7 + i) * 0.28;
      const targetY = 2.48 + Math.sin(c.orbitPhase * 1.3 + i) * 0.08 + (i % 2) * 0.14;

      c.x += (targetX - c.x) * Math.min(1, dt * 1.8);
      c.y += (targetY - c.y) * Math.min(1, dt * 2.0);
      c.z += (targetZ - c.z) * Math.min(1, dt * 1.8);

      c.rainCooldown -= simDt;
      if (c.moisture >= 0.65 && c.rainCooldown <= 0) {
        c.moisture = Math.max(0, c.moisture - 0.65);
        c.rainCooldown = Math.max(0.32, 0.92 - c.moisture * 0.08);
        this.releaseRaindrop(c, 1);
      }
    }

    // 3. Advance rising steam wisps toward clouds
    for (let i = this.steamWisps.length - 1; i >= 0; i--) {
      const w = this.steamWisps[i];
      w.progress += simDt * w.speed;
      const cloud = this.clouds[Math.min(w.targetCloudIdx, activeClouds - 1)];
      const t = Math.min(1, w.progress);
      // Smooth ease-in-out rise with gentle curl
      const ease = t * t * (3 - 2 * t);
      const swirl = Math.sin(t * Math.PI * 2.5 + w.swirlPhase) * w.swirlAmp * Math.sin(t * Math.PI);
      w.x = w.startX + (cloud.x - w.startX) * ease + swirl;
      w.y = w.startY + (cloud.y - 0.1 - w.startY) * t;
      w.z =
        w.startZ +
        (cloud.z - w.startZ) * ease +
        Math.cos(t * Math.PI * 2 + w.swirlPhase) * w.swirlAmp * 0.6 * Math.sin(t * Math.PI);

      if (w.progress >= 1) {
        cloud.moisture = Math.min(cloud.maxMoisture, cloud.moisture + 0.95);
        cloud.scalePulse = 1;
        this.steamWisps.splice(i, 1);
      }
    }

    // 4. Advance falling raindrops toward herb planters
    const soilSpeedBonus = 1 + state.upgrades.rich_soil * 0.08;
    for (let i = this.raindrops.length - 1; i >= 0; i--) {
      const d = this.raindrops[i];
      const def = HERB_DEFS[d.targetSlot];
      d.vy -= 3.6 * simDt;
      d.x += d.vx * simDt;
      d.y += d.vy * simDt;
      // Gently steer horizontally toward the planter soil while preserving wind slant early on
      d.x += (def.position[0] - d.x) * Math.min(1, simDt * 3.0);
      d.z += (def.position[2] - d.z) * Math.min(1, simDt * 3.2);

      const soilY = def.position[1] + 0.34;
      if (d.y <= soilY) {
        const herb = this.herbs[d.targetSlot];
        const dropPower = (d.golden ? 2.5 : 1.0) * soilSpeedBonus;
        herb.growth = Math.min(1, herb.growth + dropPower / def.waterNeeded);
        herb.swayPulse = 1;
        herb.waterGlow = 1;
        state.recordRaindrop(d.golden);
        playRainPlink(d.targetSlot, d.golden);

        if (
          d.golden &&
          state.keepsakes.includes('golden_whiskers') &&
          state.upgrades.tea_cat > 0 &&
          state.purrBoostUntil <= Date.now()
        ) {
          this.catPurrPulse = 1;
          state.triggerPurrBoost();
          this.spawnMote(
            ROOM_POSITIONS.teaCat[0],
            ROOM_POSITIONS.teaCat[1] + 0.52,
            ROOM_POSITIONS.teaCat[2],
            0,
            '#ffe169',
          );
          playCatPurr();
        }

        if (herb.growth >= 1) {
          this.harvestHerb(d.targetSlot, d.golden);
        }
        this.raindrops.splice(i, 1);
      }
    }

    // 5. Herb sway decay
    for (const h of this.herbs) {
      h.swayPulse = Math.max(0, h.swayPulse - dt * 2.5);
      h.waterGlow = Math.max(0, h.waterGlow - dt * 2.0);
    }

    // 6. Floating herb leaves arcing into the teapot
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const l = this.leaves[i];
      l.progress += simDt * l.speed;
      if (l.progress >= 1) {
        this.recordHerbSteep(l.kind);
        const steepMult = this.activeBlend?.steepMultiplier ?? 1;
        const payout = Math.max(1, Math.round(l.teaValue * steepMult));
        const cupCount = 1 + state.upgrades.porcelain_cups;
        this.teapotSteepPulse = 1;
        this.startOrAccumulatePour(payout, l.golden, this.currentLiquidColor, cupCount);
        this.leaves.splice(i, 1);
      }
    }

    // 6b. Physical teapot pour cycle & cup liquid refills
    if (this.pourState.active) {
      const p = (this.pourState.progress = Math.min(
        1,
        this.pourState.progress + dt / this.pourState.duration,
      ));
      const cup = this.cups[this.pourState.cupIndex];
      this.teapotPourTimer = p >= 0.2 && p <= 0.72 ? 1 : 0;

      if (p >= 0.22 && p < 0.72 && cup) {
        const pourFrac = (p - 0.22) / 0.5;
        cup.fillLevel = Math.max(cup.fillLevel, 0.12 + pourFrac * 0.88);
      }

      if (p >= 0.72 && !this.pourState.payoutAwarded) {
        this.pourState.payoutAwarded = true;
        if (cup) {
          cup.fillLevel = 1.0;
          cup.drainTimer = 0.42;
        }
        state.addTea(this.pourState.pendingTea, true);
        this.teaEvents.push({ time: this.simTime, amount: this.pourState.pendingTea });

        const cupPos = ROOM_POSITIONS.teacups[this.pourState.cupIndex] ?? ROOM_POSITIONS.teacups[0];
        this.spawnAromaPuff(cupPos[0], cupPos[1] + 0.19, cupPos[2], this.currentSteamTint, 5);
        this.spawnMote(
          cupPos[0],
          cupPos[1] + 0.28,
          cupPos[2],
          this.pourState.pendingTea,
          this.pourState.golden ? '#ffe169' : '#f4b860',
        );
        playTeaChime();
      }

      if (p >= 1) {
        this.pourState.active = false;
        this.teapotPourTimer = 0;
      }
    } else {
      this.teapotPourTimer = 0;
    }

    for (let idx = 0; idx < this.cups.length; idx++) {
      const cup = this.cups[idx];
      const activelyFilling =
        this.pourState.active && this.pourState.cupIndex === idx && this.pourState.progress < 0.72;
      if (!activelyFilling) {
        if (cup.drainTimer > 0) {
          cup.drainTimer = Math.max(0, cup.drainTimer - dt);
        } else if (cup.fillLevel > 0.12) {
          cup.fillLevel = Math.max(0.12, cup.fillLevel - dt * 1.15);
        }
      }
    }

    // 7. Rising serenity motes & cup aroma puffs
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.life += dt;
      m.y += m.vy * dt;
      if (m.life >= m.maxLife) {
        this.motes.splice(i, 1);
      }
    }

    for (let i = this.aromaPuffs.length - 1; i >= 0; i--) {
      const a = this.aromaPuffs[i];
      a.life += dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.z += a.vz * dt;
      if (a.life >= a.maxLife) {
        this.aromaPuffs.splice(i, 1);
      }
    }

    // 8. Update rolling 10-second flow telemetry twice per second
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.5) {
      this.telemetryTimer = 0;
      const windowSec = 10;
      const cutoff = this.simTime - windowSec;
      this.steamEvents = this.steamEvents.filter((e) => e.time >= cutoff);
      this.rainEvents = this.rainEvents.filter((e) => e.time >= cutoff);
      this.leafEvents = this.leafEvents.filter((e) => e.time >= cutoff);
      this.teaEvents = this.teaEvents.filter((e) => e.time >= cutoff);

      const denom = Math.max(2, Math.min(windowSec, this.simTime));
      const sum = (arr: EventStamp[]) => arr.reduce((acc, e) => acc + e.amount, 0);

      state.setTelemetry({
        steamPerMin: Math.round((sum(this.steamEvents) / denom) * 60),
        rainPerMin: Math.round((sum(this.rainEvents) / denom) * 60),
        leavesPerMin: Math.round((sum(this.leafEvents) / denom) * 60),
        teaPerSec: Number((sum(this.teaEvents) / denom).toFixed(1)),
        activeSteam: this.steamWisps.length,
        activeDrops: this.raindrops.length,
        activeLeaves: this.leaves.length,
      });
      state.setActiveBlend(this.buildBlendSnapshot());
    }
  }

  getAudioFlowMetrics(): { steamRate: number; rainRate: number } {
    const state = useGameStore.getState();
    const speedMult = this.getSpeedMultiplier();
    const boilRate = 0.95 * (1 + state.upgrades.hearth_embers * 0.28);
    const kettleMult = state.upgrades.copper_kettle > 0 ? 2.1 : 1;
    const stokeBoost = (this.kettleMainPulse + this.kettleCopperPulse) * 1.6;
    const steamRate = boilRate * kettleMult * speedMult + stokeBoost;

    const telemetryDropsPerSec = state.telemetry.rainPerMin / 60;
    const activeDropFactor = this.raindrops.length * 0.45;
    let boopBoost = 0;
    const activeClouds = this.getActiveCloudCount();
    for (let i = 0; i < activeClouds; i++) {
      boopBoost += this.clouds[i].boopPulse * 1.4;
    }
    const rainRate = Math.max(telemetryDropsPerSec, activeDropFactor) + boopBoost;

    return { steamRate, rainRate };
  }
}

export const flowEngine = new TeaRoomFlowEngine();

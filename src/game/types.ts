export type LightingPhase = 'morning' | 'golden' | 'twilight';

export type RoomMood = LightingPhase | 'auto';

export type HerbKind = 'chamomile' | 'mint' | 'jasmine' | 'matcha';

export type BlendId =
  | 'calm_mist'
  | 'jade_cloud'
  | 'moonpetal'
  | 'forest_dew'
  | 'meadow_breeze'
  | 'starlight_mint'
  | 'grand_harmony';

export interface TeaBlendDef {
  id: BlendId;
  name: string;
  herbs: readonly HerbKind[];
  liquidColor: string;
  steamTint: string;
  buffLabel: string;
  durationSec: number;
  cloudDriftMultiplier?: number;
  goldenChanceBonus?: number;
  steepMultiplier?: number;
}

export interface ActiveBlendSnapshot {
  id: BlendId;
  name: string;
  liquidColor: string;
  steamTint: string;
  buffLabel: string;
  remainingSec: number;
  durationSec: number;
}

export type UpgradeId =
  | 'hearth_embers'
  | 'copper_kettle'
  | 'cloud_nursery'
  | 'golden_dew'
  | 'planter_mint'
  | 'planter_jasmine'
  | 'planter_matcha'
  | 'rich_soil'
  | 'porcelain_cups'
  | 'paper_lanterns'
  | 'tea_cat';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  category: 'kettle' | 'cloud' | 'herb' | 'room';
  description: string;
  effectText: string;
  baseCost: number;
  costScale: number;
  maxLevel: number;
}

export interface HerbDef {
  kind: HerbKind;
  name: string;
  slotIndex: number;
  position: [number, number, number];
  leafColor: string;
  blossomColor: string;
  waterNeeded: number;
  baseTeaValue: number;
  unlockUpgrade?: UpgradeId;
  modelPath: string;
}

export function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL;
  const clean = relativePath.replace(/^\/+/, '');
  return `${base}${clean}`;
}

export const HERB_DEFS: readonly HerbDef[] = [
  {
    kind: 'chamomile',
    name: 'Chamomile',
    slotIndex: 0,
    position: [-1.1, 0.505, -1.35],
    leafColor: '#8fbf6a',
    blossomColor: '#f7d959',
    waterNeeded: 4,
    baseTeaValue: 6,
    modelPath: assetUrl('assets/models/herb_chamomile.glb'),
  },
  {
    kind: 'mint',
    name: 'Garden Mint',
    slotIndex: 1,
    position: [-0.27, 0.505, -1.35],
    leafColor: '#43be78',
    blossomColor: '#86e6a6',
    waterNeeded: 5,
    baseTeaValue: 16,
    unlockUpgrade: 'planter_mint',
    modelPath: assetUrl('assets/models/herb_mint.glb'),
  },
  {
    kind: 'jasmine',
    name: 'Night Jasmine',
    slotIndex: 2,
    position: [0.56, 0.505, -1.35],
    leafColor: '#5ea068',
    blossomColor: '#fff6d6',
    waterNeeded: 6,
    baseTeaValue: 42,
    unlockUpgrade: 'planter_jasmine',
    modelPath: assetUrl('assets/models/herb_jasmine.glb'),
  },
  {
    kind: 'matcha',
    name: 'Matcha Camellia',
    slotIndex: 3,
    position: [1.39, 0.505, -1.35],
    leafColor: '#3f8c46',
    blossomColor: '#f6a8b8',
    waterNeeded: 7,
    baseTeaValue: 110,
    unlockUpgrade: 'planter_matcha',
    modelPath: assetUrl('assets/models/herb_matcha.glb'),
  },
] as const;

export const UPGRADE_DEFS: readonly UpgradeDef[] = [
  {
    id: 'hearth_embers',
    name: 'Binchotan Embers',
    category: 'kettle',
    description: 'Glowing white-oak charcoal keeps your kettles humming steadily.',
    effectText: '+28% kettle steam rate per level',
    baseCost: 15,
    costScale: 1.55,
    maxLevel: 12,
  },
  {
    id: 'copper_kettle',
    name: 'Copper Gooseneck Kettle',
    category: 'kettle',
    description: 'Adds a second gleaming copper kettle beside your cast-iron tetsubin.',
    effectText: 'Unlocks 2nd kettle (+100% steam streams)',
    baseCost: 75,
    costScale: 1.8,
    maxLevel: 1,
  },
  {
    id: 'cloud_nursery',
    name: 'Cloud Nursery',
    category: 'cloud',
    description: 'Invites another plump tea cloud to drift beneath the cedar rafters.',
    effectText: '+1 indoor rain cloud (up to 4 clouds)',
    baseCost: 40,
    costScale: 2.35,
    maxLevel: 3,
  },
  {
    id: 'golden_dew',
    name: 'Sunbeam Condensation',
    category: 'cloud',
    description: 'Window light catches falling droplets, turning some into golden dew.',
    effectText: '+15% chance for 2.5x Golden Raindrops',
    baseCost: 90,
    costScale: 1.75,
    maxLevel: 5,
  },
  {
    id: 'planter_mint',
    name: 'Garden Mint Planter',
    category: 'herb',
    description: 'Sets a fresh cedar planter of cool, fragrant spearmint on the bench.',
    effectText: 'Unlocks Mint (16 base tea per brew)',
    baseCost: 55,
    costScale: 1,
    maxLevel: 1,
  },
  {
    id: 'planter_jasmine',
    name: 'Night Jasmine Planter',
    category: 'herb',
    description: 'Starry white blossoms that steep into luminous honeyed infusions.',
    effectText: 'Unlocks Jasmine (42 base tea per brew)',
    baseCost: 240,
    costScale: 1,
    maxLevel: 1,
  },
  {
    id: 'planter_matcha',
    name: 'Matcha Camellia Planter',
    category: 'herb',
    description: 'Shade-grown tea buds with blush camellia blooms for ceremonial brews.',
    effectText: 'Unlocks Matcha (110 base tea per brew)',
    baseCost: 850,
    costScale: 1,
    maxLevel: 1,
  },
  {
    id: 'rich_soil',
    name: 'Volcanic Leaf Mulch',
    category: 'herb',
    description: 'Nourishes every planter so herbs blossom faster and steep richer.',
    effectText: '+22% herb value & faster bloom per level',
    baseCost: 60,
    costScale: 1.62,
    maxLevel: 10,
  },
  {
    id: 'porcelain_cups',
    name: 'Hand-Thrown Teacups',
    category: 'room',
    description: 'Sets extra stoneware cups on the chabudai to share every pour.',
    effectText: '+1 teacup on table & +30% steep value',
    baseCost: 120,
    costScale: 2.6,
    maxLevel: 2,
  },
  {
    id: 'paper_lanterns',
    name: 'Washi Paper Lanterns',
    category: 'room',
    description: 'Hangs warm glowing chochin lanterns from the rafters.',
    effectText: 'Adds lanterns & +25% whole-room harmony',
    baseCost: 180,
    costScale: 1,
    maxLevel: 1,
  },
  {
    id: 'tea_cat',
    name: 'Sleeping Calico Cat',
    category: 'room',
    description: 'A cozy calico naps on a sage cushion. Pet anytime for a purr boost!',
    effectText: '+20% passive warmth & pettable 1.5x boost',
    baseCost: 320,
    costScale: 1,
    maxLevel: 1,
  },
] as const;

export const ROOM_POSITIONS = {
  kettleMain: [-1.92, 0.16, 0.58] as [number, number, number],
  kettleMainSpout: [-1.43, 0.9, 0.58] as [number, number, number],
  kettleCopper: [-1.42, 0.16, 0.18] as [number, number, number],
  kettleCopperSpout: [-0.92, 0.84, 0.18] as [number, number, number],
  teapot: [1.32, 0.465, 0.58] as [number, number, number],
  teapotLid: [1.32, 0.92, 0.58] as [number, number, number],
  teacups: [
    [1.98, 0.465, 0.78],
    [2.14, 0.465, 0.36],
    [1.62, 0.465, 1.05],
  ] as readonly [number, number, number][],
  lanterns: [
    [-1.85, 2.78, -1.65],
    [2.15, 2.78, -1.65],
  ] as readonly [number, number, number][],
  teaCat: [0.28, 0.04, 1.12] as [number, number, number],
  teaCatTwilight: [-0.56, 0.085, 1.62] as [number, number, number],
  windChime: [0.42, 2.81, -2.35] as [number, number, number],
  bambooWhisk: [1.72, 0.465, 0.16] as [number, number, number],
  ceramicBowls: [0.96, 0.465, 0.96] as [number, number, number],
  catCushion: [-0.56, 0.04, 1.62] as [number, number, number],
} as const;

export function getUpgradeCost(def: UpgradeDef, level: number): number {
  return Math.round(def.baseCost * Math.pow(def.costScale, level));
}

export function formatTea(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)}k`;
  return Math.floor(value).toLocaleString();
}

export const HERB_INFUSION_COLORS: Record<HerbKind, { liquid: string; steam: string }> = {
  chamomile: { liquid: '#e5a93c', steam: '#fbf3d8' },
  mint: { liquid: '#58b88a', steam: '#d4f5e4' },
  jasmine: { liquid: '#f2d974', steam: '#fff6d1' },
  matcha: { liquid: '#4da656', steam: '#cdecc9' },
};

export const TEA_BLENDS: readonly TeaBlendDef[] = [
  {
    id: 'grand_harmony',
    name: 'Grand Harmony',
    herbs: ['chamomile', 'mint', 'jasmine', 'matcha'],
    liquidColor: '#eab949',
    steamTint: '#ffe8a3',
    buffLabel: '+35% Steep · +15% Gold Rain · +25% Drift',
    durationSec: 24,
    steepMultiplier: 1.35,
    goldenChanceBonus: 0.15,
    cloudDriftMultiplier: 1.25,
  },
  {
    id: 'calm_mist',
    name: 'Calm Mist',
    herbs: ['chamomile', 'mint'],
    liquidColor: '#72c7b6',
    steamTint: '#c8f5ec',
    buffLabel: '+30% Cloud Drift',
    durationSec: 18,
    cloudDriftMultiplier: 1.3,
  },
  {
    id: 'jade_cloud',
    name: 'Jade Cloud',
    herbs: ['jasmine', 'matcha'],
    liquidColor: '#56b870',
    steamTint: '#c8f7d4',
    buffLabel: '+30% Steep Value',
    durationSec: 18,
    steepMultiplier: 1.3,
  },
  {
    id: 'moonpetal',
    name: 'Moonpetal',
    herbs: ['chamomile', 'jasmine'],
    liquidColor: '#efd469',
    steamTint: '#fff0b8',
    buffLabel: '+14% Golden Rain',
    durationSec: 18,
    goldenChanceBonus: 0.14,
  },
  {
    id: 'forest_dew',
    name: 'Forest Dew',
    herbs: ['mint', 'matcha'],
    liquidColor: '#3b9b6a',
    steamTint: '#b4ebd0',
    buffLabel: '+25% Drift · +15% Steep',
    durationSec: 18,
    cloudDriftMultiplier: 1.25,
    steepMultiplier: 1.15,
  },
  {
    id: 'meadow_breeze',
    name: 'Meadow Breeze',
    herbs: ['chamomile', 'matcha'],
    liquidColor: '#98c45e',
    steamTint: '#dcf2b8',
    buffLabel: '+22% Steep Value',
    durationSec: 18,
    steepMultiplier: 1.22,
  },
  {
    id: 'starlight_mint',
    name: 'Starlight Mint',
    herbs: ['mint', 'jasmine'],
    liquidColor: '#75d6b0',
    steamTint: '#d4fceb',
    buffLabel: '+10% Gold Rain · +20% Drift',
    durationSec: 18,
    goldenChanceBonus: 0.1,
    cloudDriftMultiplier: 1.2,
  },
] as const;

/**
 * Resolves the active tea blend from a chronological list of recently steeped herbs.
 * All 4 distinct herbs activate Grand Harmony; otherwise the 2 most recent distinct
 * herbs resolve to their corresponding blend.
 */
export function resolveTeaBlend(recentHerbs: readonly HerbKind[]): TeaBlendDef | null {
  const distinctRecent: HerbKind[] = [];
  for (let i = recentHerbs.length - 1; i >= 0; i--) {
    const kind = recentHerbs[i];
    if (!distinctRecent.includes(kind)) {
      distinctRecent.push(kind);
    }
  }

  if (distinctRecent.length >= 4) {
    return TEA_BLENDS[0];
  }

  if (distinctRecent.length >= 2) {
    const [a, b] = distinctRecent;
    return (
      TEA_BLENDS.find(
        (blend) => blend.herbs.length === 2 && blend.herbs.includes(a) && blend.herbs.includes(b),
      ) ?? null
    );
  }

  return null;
}

/**
 * Computes the cloud weather visual tier (1..4) from cloud & sunbeam upgrades.
 */
export function getCloudWeatherTier(cloudNurseryLevel: number, goldenDewLevel: number): number {
  const score = cloudNurseryLevel + (goldenDewLevel >= 1 ? 1 : 0) + (goldenDewLevel >= 3 ? 1 : 0);
  return Math.min(4, 1 + score);
}

export interface LifetimeStats {
  raindropsCaught: number;
  goldenDropsCaught: number;
  cloudsBooped: number;
  kettleStokes: number;
  catPets: number;
  herbsHarvested: number;
  teapotStirs: number;
}

export const HERB_TASTING_NOTES: Record<HerbKind, string> = {
  chamomile: 'Honeyed apple blossom and warm afternoon quiet.',
  mint: 'Crisp garden spearmint cooled by drifting cedar rain.',
  jasmine: 'Luminous night-blooming petals steeped beneath paper lanterns.',
  matcha: 'Velvety shade-grown leaves whisked to ceremonial jade warmth.',
};

export type KeepsakeId =
  | 'mint_heirloom'
  | 'gentle_kettle_memory'
  | 'golden_whiskers'
  | 'deep_steep_rest';

export interface KeepsakeDef {
  id: KeepsakeId;
  name: string;
  cost: number;
  description: string;
  effectText: string;
}

export const KEEPSAKE_DEFS: readonly KeepsakeDef[] = [
  {
    id: 'mint_heirloom',
    name: 'Mint Sprout Heirloom',
    cost: 1,
    description: 'Presses a sprig of spearmint between ceremony pages for every new beginning.',
    effectText: 'Start each ceremony with Garden Mint unlocked',
  },
  {
    id: 'gentle_kettle_memory',
    name: 'Gentle Kettle Memory',
    cost: 1,
    description: 'Warmth lingers in the tetsubin after dusk, leaving a small starter tea fund.',
    effectText: 'Begin each ceremony with 100 Tea',
  },
  {
    id: 'golden_whiskers',
    name: 'Golden Whiskers',
    cost: 2,
    description: 'Sunbeams catch your calico’s whiskers whenever golden dew falls in the room.',
    effectText: 'Tea Cat auto-triggers Purr Boost on golden rain',
  },
  {
    id: 'deep_steep_rest',
    name: 'Deep Steep Rest',
    cost: 2,
    description: 'Your tea room simmers peacefully through longer slumbers while you are away.',
    effectText: 'Offline progress cap 8h → 16h (90% efficiency)',
  },
] as const;

export type MilestoneId =
  | 'rainwatcher'
  | 'cloud_whisperer'
  | 'hearth_keeper'
  | 'purr_companion'
  | 'botanical_collector'
  | 'master_blender'
  | 'moonlight_devotee'
  | 'monsoon_blessing';

export interface MilestoneContext {
  stats: LifetimeStats;
  discoveredHerbs: Record<HerbKind, number>;
  ceremoniesHeld: number;
}

export interface MilestoneDef {
  id: MilestoneId;
  title: string;
  description: string;
  bonusText: string;
  target: number;
  getProgress: (ctx: MilestoneContext) => number;
  teaValueBonus?: number;
  steamRateBonus?: number;
  purrDurationBonusSec?: number;
}

export const MILESTONE_DEFS: readonly MilestoneDef[] = [
  {
    id: 'rainwatcher',
    title: 'Rainwatcher',
    description: 'Catch 25 falling raindrops across your herb planters.',
    bonusText: '+5% herb brew value',
    target: 25,
    getProgress: (ctx) => ctx.stats.raindropsCaught,
    teaValueBonus: 0.05,
  },
  {
    id: 'cloud_whisperer',
    title: 'Cloud Whisperer',
    description: 'Gently boop 15 indoor rain clouds.',
    bonusText: '+8% herb brew value',
    target: 15,
    getProgress: (ctx) => ctx.stats.cloudsBooped,
    teaValueBonus: 0.08,
  },
  {
    id: 'hearth_keeper',
    title: 'Hearth Keeper',
    description: 'Stoke the kettles 20 times to keep the steam rising.',
    bonusText: '+8% kettle steam rate',
    target: 20,
    getProgress: (ctx) => ctx.stats.kettleStokes,
    steamRateBonus: 0.08,
  },
  {
    id: 'purr_companion',
    title: 'Purr Companion',
    description: 'Pet your sleeping calico cat 10 times.',
    bonusText: '+4s Purr Boost duration',
    target: 10,
    getProgress: (ctx) => ctx.stats.catPets,
    purrDurationBonusSec: 4,
  },
  {
    id: 'botanical_collector',
    title: 'Botanical Collector',
    description: 'Harvest 30 fragrant herb leaves for the teapot.',
    bonusText: '+8% herb brew value',
    target: 30,
    getProgress: (ctx) => ctx.stats.herbsHarvested,
    teaValueBonus: 0.08,
  },
  {
    id: 'master_blender',
    title: 'Master Blender',
    description: 'Discover and harvest all 4 tea blends in your tea room.',
    bonusText: '+15% herb brew value',
    target: HERB_DEFS.length,
    getProgress: (ctx) => HERB_DEFS.filter((h) => (ctx.discoveredHerbs[h.kind] ?? 0) > 0).length,
    teaValueBonus: 0.15,
  },
  {
    id: 'moonlight_devotee',
    title: 'Moonlight Devotee',
    description: 'Complete your first Moonlight Tea Ceremony.',
    bonusText: '+10% herb brew value',
    target: 1,
    getProgress: (ctx) => ctx.ceremoniesHeld,
    teaValueBonus: 0.1,
  },
  {
    id: 'monsoon_blessing',
    title: 'Monsoon Blessing',
    description: 'Catch 250 raindrops nourishing the tea bench.',
    bonusText: '+12% herb brew value',
    target: 250,
    getProgress: (ctx) => ctx.stats.raindropsCaught,
    teaValueBonus: 0.12,
  },
] as const;

export interface MilestoneBonuses {
  unlockedIds: MilestoneId[];
  teaValueMult: number;
  steamRateMult: number;
  purrDurationBonusSec: number;
}

export function getMilestoneBonuses(ctx: MilestoneContext): MilestoneBonuses {
  const unlockedIds: MilestoneId[] = [];
  let teaValueBonus = 0;
  let steamRateBonus = 0;
  let purrDurationBonusSec = 0;

  for (const m of MILESTONE_DEFS) {
    if (m.getProgress(ctx) >= m.target) {
      unlockedIds.push(m.id);
      teaValueBonus += m.teaValueBonus ?? 0;
      steamRateBonus += m.steamRateBonus ?? 0;
      purrDurationBonusSec += m.purrDurationBonusSec ?? 0;
    }
  }

  return {
    unlockedIds,
    teaValueMult: 1 + teaValueBonus,
    steamRateMult: 1 + steamRateBonus,
    purrDurationBonusSec,
  };
}

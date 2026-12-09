export type LightingPhase = 'morning' | 'golden' | 'twilight';

export type RoomMood = LightingPhase | 'auto';

export type HerbKind = 'chamomile' | 'mint' | 'jasmine' | 'matcha';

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

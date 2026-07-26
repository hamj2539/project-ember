export const RELIC_IDS = [
  "relic.venomous_heart",
  "relic.ancient_compass",
  "relic.ember_keeper",
] as const;

export type RelicId = (typeof RELIC_IDS)[number];

export interface RelicDefinition {
  id: RelicId;
  name: string;
  description: string;
}

export const RELICS: readonly RelicDefinition[] = [
  {
    id: "relic.venomous_heart",
    name: "Venomous Heart",
    description: "Poison สะสมได้ 5 ชั้น แต่การรักษาลดลง 25%",
  },
  {
    id: "relic.ancient_compass",
    name: "Ancient Compass",
    description: "เผยตำแหน่ง POI สำคัญทั้งหมดในป่า",
  },
  {
    id: "relic.ember_keeper",
    name: "Ember Keeper",
    description: "ลด Wood ที่ใช้สร้าง Campfire ลง 1",
  },
];

export function isRelicId(value: string): value is RelicId {
  return (RELIC_IDS as readonly string[]).includes(value);
}

export function relicById(id: RelicId): RelicDefinition {
  return RELICS.find((relic) => relic.id === id)!;
}

export function campfireWoodCost(
  baseCost: number,
  relicIds: readonly string[],
): number {
  return Math.max(
    1,
    baseCost -
      (relicIds.includes("relic.ember_keeper") ? 1 : 0),
  );
}

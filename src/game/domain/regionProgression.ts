import type { BiomeId } from "./forest";

export interface RegionDefinition {
  id:
    | "region.temperate_forest"
    | "region.ashen_grove"
    | "region.ruined_wetlands";
  biomeId: BiomeId;
  order: number;
}

export interface RegionProgress {
  regionId: RegionDefinition["id"];
  seed: string;
  gatheredResourceIds: string[];
  defeatedThreatIds: string[];
}

export const REGION_ROUTE: readonly RegionDefinition[] = [
  {
    id: "region.temperate_forest",
    biomeId: "biome.temperate_forest",
    order: 0,
  },
  {
    id: "region.ashen_grove",
    biomeId: "biome.ashen_grove",
    order: 1,
  },
  {
    id: "region.ruined_wetlands",
    biomeId: "biome.ruined_wetlands",
    order: 2,
  },
];

export function regionDisplayName(regionIndex: number): string {
  const region = REGION_ROUTE[regionIndex];
  if (region === undefined) throw new Error("Unknown region index");
  return region.id
    .replace("region.", "")
    .replaceAll("_", " ")
    .toUpperCase();
}

export function regionSeed(runSeed: string, regionIndex: number): string {
  const region = REGION_ROUTE[regionIndex];
  if (region === undefined) throw new Error("Unknown region index");
  return `${runSeed}:${region.id}`;
}

export function canAdvanceRegion(regionIndex: number): boolean {
  return regionIndex < REGION_ROUTE.length - 1;
}

export function createRegionProgress(
  runSeed: string,
  regionIndex: number,
  gatheredResourceIds: readonly string[] = [],
  defeatedThreatIds: readonly string[] = [],
): RegionProgress {
  const region = REGION_ROUTE[regionIndex];
  if (region === undefined) throw new Error("Unknown region index");
  return {
    regionId: region.id,
    seed: regionSeed(runSeed, regionIndex),
    gatheredResourceIds: [...gatheredResourceIds],
    defeatedThreatIds: [...defeatedThreatIds],
  };
}

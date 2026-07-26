import { WORLD_COLUMNS, WORLD_ROWS } from "../constants";
import type { RandomSource } from "../infrastructure/seededRandom";
import type { GridCoordinate } from "./grid";
import { isGridCoordinateInBounds } from "./grid";
import type { ResourceNode } from "./resources";
import type { EnemyId } from "./tacticalCombat";

export type ForestPoiId =
  | "poi.abandoned_camp"
  | "poi.mira_event"
  | "poi.ash_shrine"
  | "poi.sunken_archive"
  | "poi.mini_cave"
  | "poi.echo_site";

export type BiomeId =
  | "biome.temperate_forest"
  | "biome.ashen_grove"
  | "biome.ruined_wetlands";

export interface ForestPoi {
  id: ForestPoiId;
  coordinate: GridCoordinate;
}

export interface ForestRegion {
  schemaVersion: 1;
  seed: string;
  biomeId: BiomeId;
  columns: number;
  rows: number;
  blockedTiles: GridCoordinate[];
  resources: ResourceNode[];
  pois: ForestPoi[];
  threats: ForestThreat[];
}

export interface ForestThreat {
  id: string;
  enemyId: Extract<
    EnemyId,
    | "enemy.wolf"
    | "enemy.spider"
    | "enemy.boar"
    | "enemy.ember_wraith"
    | "enemy.mire_stalker"
    | "enemy.bog_leech"
  >;
  coordinate: GridCoordinate;
}

export class SeededForestGenerator {
  constructor(private readonly random: RandomSource) {}

  generate(seed: string, forcedBiomeId?: BiomeId): ForestRegion {
    const biomeId = forcedBiomeId ?? biomeForSeed(seed);
    const available = this.createCandidateTiles();
    this.shuffle(available);
    const blockedTiles = available.splice(0, 26);
    const open = available.filter(
      (coordinate) =>
        !blockedTiles.some(
          (blocked) => blocked.x === coordinate.x && blocked.y === coordinate.y,
        ),
    );
    const regionalPoiId: ForestPoiId =
      biomeId === "biome.ashen_grove"
        ? "poi.ash_shrine"
        : biomeId === "biome.ruined_wetlands"
          ? "poi.sunken_archive"
          : "poi.mira_event";
    const poiIds: readonly ForestPoiId[] = [
      "poi.abandoned_camp",
      regionalPoiId,
      "poi.mini_cave",
      "poi.echo_site",
    ];
    const pois = poiIds.map((id) => ({
      id,
      coordinate: { ...open.shift()! },
    }));
    const enemyIds: readonly ForestThreat["enemyId"][] =
      biomeId === "biome.ruined_wetlands"
        ? [
            "enemy.mire_stalker",
            "enemy.mire_stalker",
            "enemy.bog_leech",
            "enemy.bog_leech",
          ]
      : biomeId === "biome.ashen_grove"
        ? ["enemy.boar", "enemy.boar", "enemy.ember_wraith", "enemy.ember_wraith"]
        : ["enemy.wolf", "enemy.wolf", "enemy.spider", "enemy.spider"];
    const threats: ForestThreat[] = enemyIds.map((enemyId, index) => ({
      id: `threat.${enemyId.replace("enemy.", "")}.${index + 1}`,
      enemyId: enemyId as ForestThreat["enemyId"],
      coordinate: { ...open.shift()! },
    }));

    const resourceSpecs = [
      ...Array(12).fill({
        kind: "tree" as const,
        prefix: "tree",
        rewardId: "item.wood" as const,
        rewardAmount: 2,
      }),
      ...Array(8).fill({
        kind: "stone" as const,
        prefix: "stone",
        rewardId: "item.stone" as const,
        rewardAmount: 2,
      }),
      ...Array(6).fill({
        kind: "ground-item" as const,
        prefix: "berry",
        rewardId: "item.berry" as const,
        rewardAmount: 1,
      }),
      ...Array(6).fill({
        kind: "ground-item" as const,
        prefix: "fiber",
        rewardId: "item.fiber" as const,
        rewardAmount: 2,
      }),
      ...Array(4).fill({
        kind: "ground-item" as const,
        prefix:
          biomeId === "biome.ruined_wetlands" ? "moss" : "herb",
        rewardId:
          biomeId === "biome.ruined_wetlands"
            ? ("item.blackwater_moss" as const)
            : ("item.herb" as const),
        rewardAmount: 1,
      }),
    ];
    const counters: Record<string, number> = {
      tree: 0,
      stone: 0,
      berry: 0,
      fiber: 0,
      herb: 0,
      moss: 0,
    };
    const resources = resourceSpecs.map((spec) => {
      counters[spec.prefix] = (counters[spec.prefix] ?? 0) + 1;
      return {
        id: `${spec.prefix}-${String(counters[spec.prefix]).padStart(2, "0")}`,
        kind: spec.kind,
        coordinate: { ...open.shift()! },
        rewardId: spec.rewardId,
        rewardAmount: spec.rewardAmount,
        gathered: false,
      };
    });
    this.carveRoutesToContent(blockedTiles, [
      ...pois.map((poi) => poi.coordinate),
      ...threats.map((threat) => threat.coordinate),
      ...resources.map((resource) => resource.coordinate),
    ]);

    return {
      schemaVersion: 1,
      seed,
      biomeId,
      columns: WORLD_COLUMNS,
      rows: WORLD_ROWS,
      blockedTiles,
      resources,
      pois,
      threats,
    };
  }

  private createCandidateTiles(): GridCoordinate[] {
    const coordinates: GridCoordinate[] = [];
    for (let y = 1; y < WORLD_ROWS - 1; y += 1) {
      for (let x = 1; x < WORLD_COLUMNS - 1; x += 1) {
        const isPlayerStart = x === 7 && y === 12;
        const isStartNeighbor = Math.abs(x - 7) + Math.abs(y - 12) <= 2;
        if (!isPlayerStart && !isStartNeighbor) {
          coordinates.push({ x, y });
        }
      }
    }
    return coordinates;
  }

  private shuffle<T>(values: T[]): void {
    for (let index = values.length - 1; index > 0; index -= 1) {
      const swapIndex = this.random.integer(0, index);
      [values[index], values[swapIndex]] = [values[swapIndex]!, values[index]!];
    }
  }

  private carveRoutesToContent(
    blockedTiles: GridCoordinate[],
    destinations: readonly GridCoordinate[],
  ): void {
    for (const destination of destinations) {
      if (isReachable(blockedTiles, PLAYER_START, destination)) {
        continue;
      }
      const route = manhattanRoute(PLAYER_START, destination);
      for (const coordinate of route) {
        const blockedIndex = blockedTiles.findIndex(
          (blocked) =>
            blocked.x === coordinate.x && blocked.y === coordinate.y,
        );
        if (blockedIndex >= 0) {
          blockedTiles.splice(blockedIndex, 1);
        }
      }
    }
  }
}

export function biomeForSeed(seed: string): BiomeId {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (Math.imul(hash, 31) + seed.charCodeAt(index)) | 0;
  }
  const index = Math.abs(hash) % 3;
  return index === 0
    ? "biome.temperate_forest"
    : index === 1
      ? "biome.ashen_grove"
      : "biome.ruined_wetlands";
}

const PLAYER_START: Readonly<GridCoordinate> = { x: 7, y: 12 };

function manhattanRoute(
  start: GridCoordinate,
  destination: GridCoordinate,
): GridCoordinate[] {
  const route: GridCoordinate[] = [];
  let x = start.x;
  let y = start.y;
  while (x !== destination.x) {
    x += destination.x > x ? 1 : -1;
    route.push({ x, y });
  }
  while (y !== destination.y) {
    y += destination.y > y ? 1 : -1;
    route.push({ x, y });
  }
  return route;
}

function isReachable(
  blockedTiles: readonly GridCoordinate[],
  start: GridCoordinate,
  destination: GridCoordinate,
): boolean {
  const blocked = new Set(
    blockedTiles.map((coordinate) => `${coordinate.x},${coordinate.y}`),
  );
  const visited = new Set([`${start.x},${start.y}`]);
  const pending: GridCoordinate[] = [{ ...start }];
  while (pending.length > 0) {
    const current = pending.shift()!;
    if (current.x === destination.x && current.y === destination.y) {
      return true;
    }
    const neighbors = [
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 },
    ];
    for (const neighbor of neighbors) {
      const key = `${neighbor.x},${neighbor.y}`;
      const insideInterior =
        neighbor.x > 0 &&
        neighbor.y > 0 &&
        neighbor.x < WORLD_COLUMNS - 1 &&
        neighbor.y < WORLD_ROWS - 1;
      if (insideInterior && !blocked.has(key) && !visited.has(key)) {
        visited.add(key);
        pending.push(neighbor);
      }
    }
  }
  return false;
}

export function isForestContentReachable(
  forest: Readonly<ForestRegion>,
  start: GridCoordinate = PLAYER_START,
): boolean {
  const destinations = [
    ...forest.pois.map((poi) => poi.coordinate),
    ...forest.threats.map((threat) => threat.coordinate),
    ...forest.resources.map((resource) => resource.coordinate),
  ];
  return destinations.every((destination) =>
    isReachable(forest.blockedTiles, start, destination),
  );
}

export function forestMapCode(seed: string): string {
  let hash = 2_166_136_261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, "0");
}

export function isForestWalkable(
  forest: Readonly<ForestRegion>,
  coordinate: GridCoordinate,
): boolean {
  if (!isGridCoordinateInBounds(coordinate, forest.columns, forest.rows)) {
    return false;
  }
  const isBorder =
    coordinate.x === 0 ||
    coordinate.y === 0 ||
    coordinate.x === forest.columns - 1 ||
    coordinate.y === forest.rows - 1;
  return (
    !isBorder &&
    !forest.blockedTiles.some(
      (blocked) => blocked.x === coordinate.x && blocked.y === coordinate.y,
    )
  );
}

import { WORLD_COLUMNS, WORLD_ROWS } from "../constants";
import type { RandomSource } from "../infrastructure/seededRandom";
import type { GridCoordinate } from "./grid";
import { isGridCoordinateInBounds } from "./grid";
import type { ResourceNode } from "./resources";
import type { EnemyId } from "./tacticalCombat";

export type ForestPoiId =
  | "poi.abandoned_camp"
  | "poi.mira_event"
  | "poi.mini_cave"
  | "poi.echo_site";

export interface ForestPoi {
  id: ForestPoiId;
  coordinate: GridCoordinate;
}

export interface ForestRegion {
  schemaVersion: 1;
  seed: string;
  columns: number;
  rows: number;
  blockedTiles: GridCoordinate[];
  resources: ResourceNode[];
  pois: ForestPoi[];
  threats: ForestThreat[];
}

export interface ForestThreat {
  id: string;
  enemyId: Extract<EnemyId, "enemy.wolf" | "enemy.spider">;
  coordinate: GridCoordinate;
}

const POI_IDS: readonly ForestPoiId[] = [
  "poi.abandoned_camp",
  "poi.mira_event",
  "poi.mini_cave",
  "poi.echo_site",
];

export class SeededForestGenerator {
  constructor(private readonly random: RandomSource) {}

  generate(seed: string): ForestRegion {
    const available = this.createCandidateTiles();
    this.shuffle(available);
    const blockedTiles = available.splice(0, 26);
    const open = available.filter(
      (coordinate) =>
        !blockedTiles.some(
          (blocked) => blocked.x === coordinate.x && blocked.y === coordinate.y,
        ),
    );
    const pois = POI_IDS.map((id) => ({
      id,
      coordinate: { ...open.shift()! },
    }));
    const threats: ForestThreat[] = [
      "enemy.wolf",
      "enemy.wolf",
      "enemy.spider",
      "enemy.spider",
    ].map((enemyId, index) => ({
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
        prefix: "herb",
        rewardId: "item.herb" as const,
        rewardAmount: 1,
      }),
    ];
    const counters: Record<string, number> = {
      tree: 0,
      stone: 0,
      berry: 0,
      fiber: 0,
      herb: 0,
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

    return {
      schemaVersion: 1,
      seed,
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

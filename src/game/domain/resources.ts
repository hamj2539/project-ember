import type { GridCoordinate } from "./grid";

export type ResourceKind = "tree" | "stone" | "ground-item";

export interface ResourceNode {
  id: string;
  kind: ResourceKind;
  coordinate: GridCoordinate;
  rewardId:
    | "item.wood"
    | "item.stone"
    | "item.berry"
    | "item.fiber"
    | "item.herb"
    | "item.blackwater_moss";
  rewardAmount: number;
  gathered: boolean;
}

export const PLACEHOLDER_RESOURCES: readonly ResourceNode[] = [
  {
    id: "tree-01",
    kind: "tree",
    coordinate: { x: 9, y: 10 },
    rewardId: "item.wood",
    rewardAmount: 2,
    gathered: false,
  },
  {
    id: "stone-01",
    kind: "stone",
    coordinate: { x: 6, y: 9 },
    rewardId: "item.stone",
    rewardAmount: 2,
    gathered: false,
  },
  {
    id: "berry-01",
    kind: "ground-item",
    coordinate: { x: 8, y: 13 },
    rewardId: "item.berry",
    rewardAmount: 1,
    gathered: false,
  },
];

export function isSameCoordinate(a: GridCoordinate, b: GridCoordinate): boolean {
  return a.x === b.x && a.y === b.y;
}

export function manhattanDistance(a: GridCoordinate, b: GridCoordinate): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

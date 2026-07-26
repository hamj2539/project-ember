import { describe, expect, it } from "vitest";
import { findPath, findPathToTarget } from "../src/game/domain/pathfinding";

const bounds = { columns: 6, rows: 6 };
const coordinateKey = ({ x, y }: { x: number; y: number }): string => `${x},${y}`;

describe("orthogonal A* pathfinding", () => {
  it("reaches a target deterministically around obstacles without diagonals", () => {
    const blocked = new Set(["2,1", "2,2", "2,3"]);
    const walkable = (coordinate: { x: number; y: number }): boolean =>
      !blocked.has(coordinateKey(coordinate));

    const first = findPath({ x: 1, y: 2 }, { x: 4, y: 2 }, walkable, bounds);
    const second = findPath({ x: 1, y: 2 }, { x: 4, y: 2 }, walkable, bounds);

    expect(first).toEqual(second);
    expect(first?.at(-1)).toEqual({ x: 4, y: 2 });
    for (let index = 1; index < (first?.length ?? 0); index += 1) {
      const previous = first![index - 1]!;
      const current = first![index]!;
      expect(Math.abs(current.x - previous.x) + Math.abs(current.y - previous.y)).toBe(1);
    }
  });

  it("uses the nearest reachable interaction tile for an occupied target", () => {
    const walkable = (coordinate: { x: number; y: number }): boolean =>
      coordinateKey(coordinate) !== "3,3";
    const path = findPathToTarget({ x: 1, y: 3 }, { x: 3, y: 3 }, walkable, bounds);
    expect(path?.at(-1)).toEqual({ x: 2, y: 3 });
  });

  it("returns null when no path exists", () => {
    const blocked = new Set(["1,0", "0,1"]);
    const walkable = (coordinate: { x: number; y: number }): boolean =>
      !blocked.has(coordinateKey(coordinate));
    expect(findPath({ x: 0, y: 0 }, { x: 5, y: 5 }, walkable, bounds)).toBeNull();
  });
});

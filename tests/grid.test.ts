import { describe, expect, it } from "vitest";
import {
  EXPLORATION_VIEWPORT,
  gridToWorldCenter,
  isGridCoordinateInBounds,
  isPointInsideViewport,
  isWalkablePlaceholderTile,
  screenToGrid,
  worldToGrid,
} from "../src/game/domain/grid";

describe("grid coordinate conversion", () => {
  it("round-trips a grid coordinate through its world center", () => {
    expect(worldToGrid(gridToWorldCenter({ x: 8, y: 13 }))).toEqual({ x: 8, y: 13 });
  });

  it("accounts for the viewport offset and camera scroll", () => {
    expect(screenToGrid({ x: 30, y: 118 }, { x: 120, y: 300 })).toEqual({ x: 2, y: 5 });
  });

  it("rejects HUD and bottom overlay input", () => {
    expect(screenToGrid({ x: 30, y: 40 }, { x: 0, y: 0 })).toBeNull();
    expect(screenToGrid({ x: 30, y: 700 }, { x: 0, y: 0 })).toBeNull();
  });
});

describe("grid bounds and placeholder walkability", () => {
  it("uses exclusive right and bottom viewport edges", () => {
    expect(isPointInsideViewport({ x: 539, y: 655 }, EXPLORATION_VIEWPORT)).toBe(true);
    expect(isPointInsideViewport({ x: 540, y: 655 }, EXPLORATION_VIEWPORT)).toBe(false);
    expect(isPointInsideViewport({ x: 539, y: 656 }, EXPLORATION_VIEWPORT)).toBe(false);
  });

  it("accepts only integer coordinates inside the 15 by 24 map", () => {
    expect(isGridCoordinateInBounds({ x: 14, y: 23 })).toBe(true);
    expect(isGridCoordinateInBounds({ x: 15, y: 23 })).toBe(false);
    expect(isGridCoordinateInBounds({ x: 1.5, y: 4 })).toBe(false);
  });

  it("marks borders and the deterministic rock cluster as blocked", () => {
    expect(isWalkablePlaceholderTile({ x: 0, y: 8 })).toBe(false);
    expect(isWalkablePlaceholderTile({ x: 4, y: 7 })).toBe(false);
    expect(isWalkablePlaceholderTile({ x: 7, y: 12 })).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { GAME_HEIGHT, GAME_WIDTH, TILE_SIZE } from "../src/game/constants";

describe("portrait technical constants", () => {
  it("uses a 9:16 logical canvas", () => {
    expect(GAME_WIDTH / GAME_HEIGHT).toBeCloseTo(9 / 16);
  });

  it("fits nine tiles across the logical width", () => {
    expect(GAME_WIDTH / TILE_SIZE).toBe(9);
  });
});

import { describe, expect, it } from "vitest";
import { EchoController } from "../src/game/domain/echo";
import type { GameSaveData } from "../src/game/infrastructure/saveRepository";

function active(loopNumber: number): GameSaveData {
  return {
    schemaVersion: 1,
    savedAt: "2026-07-25T12:00:00.000Z",
    meta: { loopNumber, ember: 0, echoes: [] },
    run: {
      runId: `run-${loopNumber}`,
      seed: "echo",
      status: "active",
      gameMinutes: 500,
      player: {
        coordinate: { x: 7, y: 12 },
        health: 100,
        nourishment: 100,
        inventory: [{ itemId: "item.bow", amount: 1 }],
      },
      world: {
        currentRegionId: "forest",
        random: { schemaVersion: 1, seed: "echo", state: 1, cursor: 0 },
      },
      mira: null,
      buildTags: ["bow", "poison"],
    },
  };
}

describe("legacy echo", () => {
  it("records a lost item and source loop/build", () => {
    const echo = new EchoController().recordFromDeadRun(active(4));
    expect(echo).toMatchObject({
      sourceLoop: 4,
      buildTags: ["bow", "poison"],
      item: { itemId: "item.bow", amount: 1 },
      seenInLoop: null,
    });
  });

  it("spawns during either of the next two loops, but not later", () => {
    const controller = new EchoController();
    const echo = controller.recordFromDeadRun(active(4))!;
    for (const loop of [5, 6]) {
      const state = active(loop);
      state.meta.echoes = [echo];
      expect(controller.findSpawnable(state)?.id).toBe(echo.id);
    }
    const expired = active(7);
    expired.meta.echoes = [echo];
    expect(controller.findSpawnable(expired)).toBeNull();
  });

  it("inspection references the source and marks the echo consumed", () => {
    const controller = new EchoController();
    const state = active(5);
    const echo = controller.recordFromDeadRun(active(4))!;
    state.meta.echoes = [echo];
    const result = controller.inspectAndConsume(state, echo.id);
    expect(result.text).toContain("LOOP 4");
    expect(result.text).toContain("bow + poison");
    expect(result.state.meta.echoes?.[0]?.seenInLoop).toBe(5);
    expect(controller.findSpawnable(result.state)).toBeNull();
  });
});

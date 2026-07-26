import { describe, expect, it } from "vitest";
import {
  LegacyController,
  STARTING_MEMORIES,
} from "../src/game/domain/legacy";
import type { GameSaveData } from "../src/game/infrastructure/saveRepository";

function betweenRuns(ember = 3): GameSaveData {
  return {
    schemaVersion: 1,
    savedAt: "2026-07-25T12:00:00.000Z",
    meta: {
      loopNumber: 2,
      ember,
      chronicles: [],
      knownBlueprintIds: [],
      unlockedMemoryIds: [],
      selectedMemoryId: null,
    },
    run: null,
  };
}

describe("Starting Memory choice", () => {
  it("defines the two vertical-slice memories", () => {
    expect(STARTING_MEMORIES.map((memory) => memory.id)).toEqual([
      "memory.survivors_pack",
      "memory.hunters_instinct",
    ]);
  });

  it("grants the minimum unlock cost to a migrated save with no available choice", () => {
    const legacy = new LegacyController();
    const repaired = legacy.ensureMemoryChoiceAvailable(betweenRuns(0));
    expect(repaired.meta.ember).toBe(2);
    expect(repaired.run).toBeNull();
  });

  it("does not grant Ember when an unlocked choice is already available", () => {
    const state = betweenRuns(0);
    state.meta.unlockedMemoryIds = ["memory.survivors_pack"];
    expect(new LegacyController().ensureMemoryChoiceAvailable(state)).toBe(state);
  });

  it("spends Ember, unlocks, and selects exactly one Memory before a run", () => {
    const legacy = new LegacyController();
    const result = legacy.selectMemoryAndStartRun(
      betweenRuns(),
      "memory.hunters_instinct",
      "loop-2-seed",
    );
    expect(result.spentEmber).toBe(2);
    expect(result.state.meta).toMatchObject({
      ember: 1,
      unlockedMemoryIds: ["memory.hunters_instinct"],
      selectedMemoryId: "memory.hunters_instinct",
    });
    expect(result.state.run?.status).toBe("active");
    expect(() =>
      legacy.selectMemoryAndStartRun(
        result.state,
        "memory.survivors_pack",
        "another-seed",
      ),
    ).toThrow("only be chosen before a run");
  });

  it("does not charge Ember again for an unlocked Memory", () => {
    const state = betweenRuns(0);
    state.meta.unlockedMemoryIds = ["memory.survivors_pack"];
    const result = new LegacyController().selectMemoryAndStartRun(
      state,
      "memory.survivors_pack",
      "repeat-memory",
    );
    expect(result.spentEmber).toBe(0);
    expect(result.state.meta.ember).toBe(0);
  });

  it("rejects an unaffordable unlock", () => {
    expect(() =>
      new LegacyController().selectMemoryAndStartRun(
        betweenRuns(1),
        "memory.hunters_instinct",
        "poor-loop",
      ),
    ).toThrow("Not enough Ember");
  });

  it("changes starting options without completing Sword, Bow, or Poison builds", () => {
    const legacy = new LegacyController();
    const survivor = legacy.selectMemoryAndStartRun(
      betweenRuns(),
      "memory.survivors_pack",
      "survivor",
    );
    const hunter = legacy.selectMemoryAndStartRun(
      betweenRuns(),
      "memory.hunters_instinct",
      "hunter",
    );
    expect(survivor.state.run?.player.inventory).not.toEqual(
      hunter.state.run?.player.inventory,
    );
    for (const result of [survivor, hunter]) {
      const itemIds = result.state.run?.player.inventory.map((item) => item.itemId);
      expect(itemIds).not.toContain("item.sword");
      expect(itemIds).not.toContain("item.bow");
      expect(itemIds).not.toContain("item.poison_coating");
    }
  });
});

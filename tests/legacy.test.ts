import { describe, expect, it } from "vitest";
import {
  LegacyController,
  STARTING_MEMORIES,
  createLoopSeed,
  legacyBoonForState,
} from "../src/game/domain/legacy";
import { SeededForestGenerator } from "../src/game/domain/forest";
import { SeededRandom } from "../src/game/infrastructure/seededRandom";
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
  it("assigns a different repeatable forest seed to each loop", () => {
    const firstSeed = createLoopSeed(1, "campaign-a");
    const secondSeed = createLoopSeed(2, "campaign-a");
    const first = new SeededForestGenerator(
      new SeededRandom(firstSeed),
    ).generate(firstSeed);
    const repeatedFirst = new SeededForestGenerator(
      new SeededRandom(firstSeed),
    ).generate(firstSeed);
    const second = new SeededForestGenerator(
      new SeededRandom(secondSeed),
    ).generate(secondSeed);

    expect(first).toEqual(repeatedFirst);
    expect(second).not.toEqual(first);
  });

  it("assigns a different first-loop seed after a full campaign reset", () => {
    expect(createLoopSeed(1, "campaign-a")).not.toBe(
      createLoopSeed(1, "campaign-b"),
    );
  });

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

  it("grants the previous campaign ending boon exactly when starting a run", () => {
    const state = betweenRuns();
    state.meta.chronicles = [
      {
        id: "chronicle.previous",
        runId: "run-loop-1",
        loopNumber: 1,
        causeOfDeathId: "outcome.bog_colossus_defeated",
        buildTags: [],
        miraRecruited: false,
        keyEvents: ["campaign_ending_mire-healer"],
        gameMinutes: 800,
        createdAt: "2026-07-25T10:00:00.000Z",
      },
    ];
    expect(legacyBoonForState(state)).toMatchObject({
      endingId: "mire-healer",
      items: [{ itemId: "item.mire_antidote", amount: 1 }],
    });
    const result = new LegacyController().selectMemoryAndStartRun(
      state,
      "memory.survivors_pack",
      "boon-loop",
    );
    expect(result.state.run?.player.inventory).toContainEqual({
      itemId: "item.mire_antidote",
      amount: 1,
    });
    expect(result.state.run?.keyEvents).toContain(
      "claimed_legacy_boon_mire-healer",
    );
    expect(() =>
      new LegacyController().selectMemoryAndStartRun(
        result.state,
        "memory.survivors_pack",
        "duplicate",
      ),
    ).toThrow("only be chosen before a run");
  });
});

import { describe, expect, it } from "vitest";
import { VictoryCoordinator } from "../src/game/application/VictoryCoordinator";
import {
  SaveRepository,
  type DeathLock,
  type GameSaveData,
  type SaveStorage,
} from "../src/game/infrastructure/saveRepository";

class MemoryStorage implements SaveStorage {
  readonly slots = new Map<string, unknown>();

  async readSlot(key: "current" | "backup" | "death-lock"): Promise<unknown> {
    return structuredClone(this.slots.get(key));
  }

  async commitCurrent(current: GameSaveData, previous: unknown): Promise<void> {
    if (previous !== undefined && previous !== null) {
      this.slots.set("backup", structuredClone(previous));
    }
    this.slots.set("current", structuredClone(current));
  }

  async writeDeathLock(lock: DeathLock): Promise<void> {
    this.slots.set("death-lock", structuredClone(lock));
  }

  async clearDeathLock(): Promise<void> {
    this.slots.delete("death-lock");
  }

  async clearAll(): Promise<void> {
    this.slots.clear();
  }
}

function activeRun(): GameSaveData {
  return {
    schemaVersion: 1,
    savedAt: "2026-07-26T00:00:00.000Z",
    meta: {
      loopNumber: 4,
      ember: 2,
      chronicles: [],
      knownBlueprintIds: [],
      unlockedMemoryIds: [],
    },
    run: {
      runId: "run-victory",
      seed: "victory-seed",
      status: "active",
      gameMinutes: 760,
      player: {
        coordinate: { x: 4, y: 4 },
        health: 70,
        nourishment: 60,
        inventory: [
          { itemId: "item.bow", amount: 1 },
          { itemId: "item.arrow", amount: 8 },
          { itemId: "item.bandage", amount: 1 },
        ],
      },
      world: {
        currentRegionId: "poi.mini_cave",
        random: {
          schemaVersion: 1,
          seed: "victory-seed",
          state: 1,
          cursor: 2,
        },
        currentRegionIndex: 1,
        regionProgress: [
          {
            regionId: "region.temperate_forest",
            seed: "victory-seed:region.temperate_forest",
            gatheredResourceIds: [],
            defeatedThreatIds: [],
          },
          {
            regionId: "region.ashen_grove",
            seed: "victory-seed:region.ashen_grove",
            gatheredResourceIds: [],
            defeatedThreatIds: [],
          },
          {
            regionId: "region.ruined_wetlands",
            seed: "victory-seed:region.ruined_wetlands",
            gatheredResourceIds: [],
            defeatedThreatIds: [],
          },
        ],
      },
      mira: {
        schemaVersion: 1,
        status: "recruited",
        trust: 1,
        capabilityTags: ["alchemy"],
      },
      buildTags: ["bow", "poison"],
      keyEvents: ["entered_cave"],
    },
  };
}

describe("victory completion", () => {
  it("reconciles loot and consumption before writing a victory Chronicle", async () => {
    const storage = new MemoryStorage();
    const repository = new SaveRepository(storage);
    const state = activeRun();
    await repository.save(state);
    const victory = new VictoryCoordinator(
      repository,
      () => "2026-07-26T01:00:00.000Z",
    );
    const summary = await victory.completeVictory(state, {
      remainingHealth: 42,
      loot: [{ itemId: "item.venom_gland", amount: 1 }],
      relicIds: ["relic.venomous_heart"],
      spent: {
        arrows: 3,
        bandages: 1,
        poisonCoatings: 0,
        sharpeningOils: 0,
        antidotes: 0,
      },
    });

    expect(summary).toMatchObject({
      loopNumber: 4,
      buildTags: ["bow", "poison"],
      miraRecruited: true,
    });
    const saved = (await repository.load()).state!;
    expect(saved.run?.status).toBe("victory");
    expect(saved.run?.player.health).toBe(42);
    expect(saved.run?.player.inventory).toEqual(
      expect.arrayContaining([
        { itemId: "item.arrow", amount: 5 },
        { itemId: "item.venom_gland", amount: 1 },
      ]),
    );
    expect(saved.meta.chronicles?.[0]?.causeOfDeathId).toBe(
      "outcome.spider_matriarch_defeated",
    );
    expect(saved.meta.discoveredRelicIds).toEqual([
      "relic.venomous_heart",
    ]);
    expect(saved.run?.keyEvents).toContain(
      "completed_route_forest_to_ashen_grove",
    );
    expect(saved.run?.keyEvents).toContain(
      "completed_route_temperate_to_ashen_to_wetlands",
    );
  });

  it("awards victory Ember and prepares the next memory choice", async () => {
    const storage = new MemoryStorage();
    const repository = new SaveRepository(storage);
    const state = activeRun();
    await repository.save(state);
    const victory = new VictoryCoordinator(repository);
    await victory.completeVictory(state, {
      remainingHealth: 50,
      loot: [],
      relicIds: [],
      spent: {
        arrows: 0,
        bandages: 0,
        poisonCoatings: 0,
        sharpeningOils: 0,
        antidotes: 0,
      },
    });
    const next = await victory.prepareNextLoop();
    expect(next.run).toBeNull();
    expect(next.meta.loopNumber).toBe(5);
    expect(next.meta.ember).toBe(7);
    expect(next.meta.chronicles).toHaveLength(1);
  });

  it("records a Bog Colossus victory in the Chronicle", async () => {
    const storage = new MemoryStorage();
    const repository = new SaveRepository(storage);
    const state = activeRun();
    await repository.save(state);
    const victory = new VictoryCoordinator(repository);
    await victory.completeVictory(state, {
      bossEnemyId: "enemy.bog_colossus",
      remainingHealth: 18,
      loot: [],
      relicIds: [],
      spent: {
        arrows: 0,
        bandages: 0,
        poisonCoatings: 0,
        sharpeningOils: 0,
        antidotes: 1,
      },
    });
    const saved = (await repository.load()).state!;
    expect(saved.meta.chronicles?.[0]?.causeOfDeathId).toBe(
      "outcome.bog_colossus_defeated",
    );
    expect(saved.run?.keyEvents).toContain("defeated_bog_colossus");
    expect(saved.run?.keyEvents).toContain(
      "campaign_ending_loopbreaker",
    );
  });
});

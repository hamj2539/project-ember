import { describe, expect, it } from "vitest";
import {
  createDeathContextFromRun,
  DeathCoordinator,
} from "../src/game/application/DeathCoordinator";
import {
  SaveRepository,
  type DeathLock,
  type GameSaveData,
  type SaveStorage,
} from "../src/game/infrastructure/saveRepository";

class OrderedMemoryStorage implements SaveStorage {
  readonly slots = new Map<string, unknown>();
  readonly operations: string[] = [];

  async readSlot(key: "current" | "backup" | "death-lock"): Promise<unknown> {
    return structuredClone(this.slots.get(key));
  }

  async commitCurrent(current: GameSaveData, previous: unknown): Promise<void> {
    this.operations.push(`save:${current.run?.status ?? "closed"}`);
    if (previous !== undefined && previous !== null) {
      this.slots.set("backup", structuredClone(previous));
    }
    this.slots.set("current", structuredClone(current));
  }

  async writeDeathLock(lock: DeathLock): Promise<void> {
    this.operations.push("death-lock");
    this.slots.set("death-lock", structuredClone(lock));
  }

  async clearDeathLock(): Promise<void> {
    this.operations.push("clear-death-lock");
    this.slots.delete("death-lock");
  }

  async clearAll(): Promise<void> {
    this.operations.push("clear-all");
    this.slots.clear();
  }
}

function activeSave(): GameSaveData {
  return {
    schemaVersion: 1,
    savedAt: "2026-07-25T10:00:00.000Z",
    meta: {
      loopNumber: 2,
      ember: 4,
      chronicles: [],
      knownBlueprintIds: ["recipe.bow"],
      unlockedMemoryIds: ["memory.survivors_pack"],
    },
    run: {
      runId: "run-doomed",
      seed: "death-seed",
      status: "active",
      gameMinutes: 720,
      player: {
        coordinate: { x: 3, y: 3 },
        health: 0,
        nourishment: 12,
        inventory: [
          { itemId: "item.bow", amount: 1 },
          { itemId: "item.arrow", amount: 4 },
        ],
      },
      world: {
        currentRegionId: "poi.mini_cave",
        random: {
          schemaVersion: 1,
          seed: "death-seed",
          state: 42,
          cursor: 9,
        },
      },
      mira: {
        schemaVersion: 1,
        status: "recruited",
        trust: 2,
        capabilityTags: ["alchemy"],
      },
      buildTags: ["bow", "poison"],
      keyEvents: ["recruited_mira", "entered_cave"],
    },
  };
}

describe("permadeath transaction", () => {
  it("derives Chronicle facts from the actual run without inventing a build", () => {
    const state = activeSave();
    state.run!.buildTags = ["sword"];
    state.run!.keyEvents = ["recruited_mira", "entered_cave"];

    expect(
      createDeathContextFromRun(
        state,
        "cause.spider_matriarch_venom_cone",
        "fought_spider_matriarch",
      ),
    ).toEqual({
      causeOfDeathId: "cause.spider_matriarch_venom_cone",
      buildTags: ["sword"],
      keyEvents: [
        "recruited_mira",
        "entered_cave",
        "fought_spider_matriarch",
      ],
    });
  });

  it("does not duplicate a final event already recorded in the run", () => {
    const state = activeSave();
    state.run!.keyEvents!.push("fought_spider_matriarch");

    expect(
      createDeathContextFromRun(
        state,
        "cause.poison",
        "fought_spider_matriarch",
      ).keyEvents,
    ).toEqual([
      "recruited_mira",
      "entered_cave",
      "fought_spider_matriarch",
    ]);
  });

  it("writes death-lock before committing dead state and Chronicle", async () => {
    const storage = new OrderedMemoryStorage();
    const repository = new SaveRepository(storage);
    await repository.save(activeSave());
    storage.operations.length = 0;
    const death = new DeathCoordinator(
      repository,
      () => "2026-07-25T10:30:00.000Z",
    );
    const summary = await death.beginDeath(activeSave(), {
      causeOfDeathId: "cause.spider_matriarch_venom_cone",
      buildTags: ["bow", "poison"],
      keyEvents: ["recruited_mira", "entered_cave"],
    });

    expect(storage.operations.slice(0, 2)).toEqual(["death-lock", "save:dead"]);
    expect(summary).toMatchObject({
      causeOfDeathId: "cause.spider_matriarch_venom_cone",
      buildTags: ["bow", "poison"],
      miraRecruited: true,
      chronicleId: "chronicle.run-doomed",
    });
    const dead = storage.slots.get("current") as GameSaveData;
    expect(dead.run?.status).toBe("dead");
    expect(dead.meta.chronicles).toHaveLength(1);
    expect(dead.meta.echoes?.[0]).toMatchObject({
      sourceLoop: 2,
      buildTags: ["bow", "poison"],
      seenInLoop: null,
    });
    expect(dead.meta.echoes?.[0]?.item?.amount).toBeGreaterThanOrEqual(1);
  });

  it("separates lost run state from remembered progression", async () => {
    const storage = new OrderedMemoryStorage();
    const repository = new SaveRepository(storage);
    const death = new DeathCoordinator(repository);
    const summary = await death.beginDeath(activeSave(), {
      causeOfDeathId: "cause.poison",
      buildTags: ["poison"],
      keyEvents: [],
    });
    expect(summary.lost).toEqual(
      expect.arrayContaining(["โลกและตำแหน่งปัจจุบัน", "แคมป์", "Mira ในลูปนี้"]),
    );
    expect(summary.remembered).toEqual(
      expect.arrayContaining(["Chronicle", "1 Blueprints", "1 Starting Memories"]),
    );
  });
});

describe("death recovery and restart", () => {
  it("recovers a minimal summary after a crash immediately following death-lock", async () => {
    const storage = new OrderedMemoryStorage();
    const repository = new SaveRepository(storage);
    await repository.save(activeSave());
    await repository.writeDeathLock({
      schemaVersion: 1,
      runId: "run-doomed",
      causeOfDeathId: "cause.poison",
      createdAt: "2026-07-25T10:30:00.000Z",
    });
    const summary = await new DeathCoordinator(repository).recoverPendingSummary();
    expect(summary).toMatchObject({
      runId: "run-doomed",
      causeOfDeathId: "cause.poison",
      chronicleId: null,
      recoveredFromLock: true,
    });
  });

  it("never returns a dead run through normal resume", async () => {
    const storage = new OrderedMemoryStorage();
    const repository = new SaveRepository(storage);
    const death = new DeathCoordinator(repository);
    await death.beginDeath(activeSave(), {
      causeOfDeathId: "cause.poison",
      buildTags: [],
      keyEvents: [],
    });
    await expect(death.loadPlayableRun()).resolves.toBeNull();
  });

  it("skips summary, closes the dead run, and prepares the next loop immediately", async () => {
    const storage = new OrderedMemoryStorage();
    const repository = new SaveRepository(storage);
    const death = new DeathCoordinator(
      repository,
      () => "2026-07-25T10:30:00.000Z",
    );
    await death.beginDeath(activeSave(), {
      causeOfDeathId: "cause.poison",
      buildTags: ["poison"],
      keyEvents: [],
    });
    const next = await death.closeDeadRunAndPrepareNextLoop();
    expect(next.run).toBeNull();
    expect(next.meta.loopNumber).toBe(3);
    expect(next.meta.ember).toBe(7);
    expect(next.meta.chronicles).toHaveLength(1);
    await expect(repository.readDeathLock()).resolves.toBeNull();
  });
});

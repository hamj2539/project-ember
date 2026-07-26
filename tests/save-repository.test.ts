import { describe, expect, it } from "vitest";
import { SaveCoordinator } from "../src/game/application/SaveCoordinator";
import {
  SaveRepository,
  validateGameSaveData,
  validatePlainData,
  type DeathLock,
  type GameSaveData,
  type SaveStorage,
} from "../src/game/infrastructure/saveRepository";

class MemorySaveStorage implements SaveStorage {
  readonly slots = new Map<string, unknown>();
  commits = 0;

  async readSlot(key: "current" | "backup" | "death-lock"): Promise<unknown> {
    return structuredClone(this.slots.get(key));
  }

  async commitCurrent(current: GameSaveData, previous: unknown): Promise<void> {
    if (previous !== undefined && previous !== null) {
      this.slots.set("backup", structuredClone(previous));
    }
    this.slots.set("current", structuredClone(current));
    this.commits += 1;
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

function sampleSave(minutes = 480): GameSaveData {
  return {
    schemaVersion: 1,
    savedAt: "2026-07-25T12:00:00.000Z",
    meta: { loopNumber: 1, ember: 0 },
    run: {
      runId: "run-test",
      seed: "test-seed",
      status: "active",
      gameMinutes: minutes,
      player: {
        coordinate: { x: 7, y: 12 },
        health: 100,
        nourishment: 99,
        inventory: [{ itemId: "item.wood", amount: 2 }],
      },
      world: {
        currentRegionId: "region.temperate_forest",
        random: {
          schemaVersion: 1,
          seed: "test-seed",
          state: 123,
          cursor: 4,
        },
      },
      mira: null,
    },
  };
}

describe("save repository", () => {
  it("round-trips schema-version-one plain save data", async () => {
    const storage = new MemorySaveStorage();
    const repository = new SaveRepository(storage);
    await repository.save(sampleSave());
    await expect(repository.load()).resolves.toEqual({
      state: sampleSave(),
      source: "current",
      recovered: false,
    });
  });

  it("copies current to backup before committing the next state", async () => {
    const storage = new MemorySaveStorage();
    const repository = new SaveRepository(storage);
    await repository.save(sampleSave(480));
    await repository.save(sampleSave(500));
    expect((storage.slots.get("backup") as GameSaveData).run?.gameMinutes).toBe(480);
    expect((storage.slots.get("current") as GameSaveData).run?.gameMinutes).toBe(500);
  });

  it("recovers a corrupt current slot from the last known-good backup", async () => {
    const storage = new MemorySaveStorage();
    const repository = new SaveRepository(storage);
    await repository.save(sampleSave(480));
    await repository.save(sampleSave(500));
    storage.slots.set("current", { schemaVersion: 999, broken: true });
    await expect(repository.load()).resolves.toMatchObject({
      source: "backup",
      recovered: true,
      state: { schemaVersion: 1 },
    });
    expect((storage.slots.get("current") as GameSaveData).run?.gameMinutes).toBe(480);
  });

  it("writes and clears a death lock independently", async () => {
    const repository = new SaveRepository(new MemorySaveStorage());
    const lock: DeathLock = {
      schemaVersion: 1,
      runId: "run-test",
      causeOfDeathId: "cause.poison",
      createdAt: "2026-07-25T12:10:00.000Z",
    };
    await repository.writeDeathLock(lock);
    await expect(repository.readDeathLock()).resolves.toEqual(lock);
    await repository.clearDeathLock();
    await expect(repository.readDeathLock()).resolves.toBeNull();
  });

  it("resets current, backup, and death-lock together", async () => {
    const storage = new MemorySaveStorage();
    const repository = new SaveRepository(storage);
    await repository.save(sampleSave(480));
    await repository.save(sampleSave(500));
    await repository.writeDeathLock({
      schemaVersion: 1,
      runId: "run-test",
      causeOfDeathId: "cause.test",
      createdAt: "2026-07-25T12:10:00.000Z",
    });
    await repository.reset();
    expect(storage.slots.size).toBe(0);
    await expect(repository.load()).resolves.toMatchObject({
      state: null,
      source: "empty",
    });
  });
});

describe("plain data validation", () => {
  it("rejects functions, cycles, class instances, and invalid schemas", () => {
    expect(() => validatePlainData({ callback: () => undefined })).toThrow();
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    expect(() => validatePlainData(cyclic)).toThrow("cycle");
    class PhaserLikeObject {
      x = 1;
    }
    expect(() => validatePlainData({ sceneObject: new PhaserLikeObject() })).toThrow(
      "class, DOM, or engine object",
    );
    expect(() => validateGameSaveData({ schemaVersion: 2 })).toThrow();
    const invalidResources = sampleSave();
    invalidResources.run!.world.gatheredResourceIds = [42 as unknown as string];
    expect(() => validateGameSaveData(invalidResources)).toThrow(
      "Invalid run save data",
    );
  });
});

describe("save triggers", () => {
  it("serializes important mutations through the coordinator", async () => {
    const storage = new MemorySaveStorage();
    const coordinator = new SaveCoordinator(new SaveRepository(storage));
    await Promise.all([
      coordinator.save("important-loot", sampleSave(490)),
      coordinator.save("combat-end", sampleSave(500)),
      coordinator.save("visibility-change", sampleSave(510)),
    ]);
    expect(storage.commits).toBe(3);
    expect((storage.slots.get("current") as GameSaveData).run?.gameMinutes).toBe(510);
  });
});

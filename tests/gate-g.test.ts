import { describe, expect, it } from "vitest";
import { itemRegistry } from "../src/game/data/itemRegistry";
import { MiniCaveController } from "../src/game/domain/dungeon";
import { Inventory } from "../src/game/domain/inventory";
import {
  REGION_ROUTE,
  createRegionProgress,
} from "../src/game/domain/regionProgression";
import { resolveRouteConsequence } from "../src/game/domain/routeConsequences";
import { resolveCampaignEnding } from "../src/game/domain/storyCampaign";
import { travelEncounter } from "../src/game/domain/travelEncounters";
import {
  SaveRepository,
  type DeathLock,
  type GameSaveData,
  type SaveStorage,
} from "../src/game/infrastructure/saveRepository";

class GateGStorage implements SaveStorage {
  private readonly slots = new Map<string, unknown>();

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

function gateState(): GameSaveData {
  return {
    schemaVersion: 1,
    savedAt: "2026-07-26T12:00:00.000Z",
    meta: {
      loopNumber: 3,
      ember: 0,
      chronicles: [],
    },
    run: {
      runId: "gate-g-loop",
      seed: "gate-g-seed",
      status: "active",
      gameMinutes: 480,
      player: {
        coordinate: { x: 7, y: 12 },
        health: 100,
        nourishment: 100,
        inventory: [{ itemId: "item.berry", amount: 3 }],
      },
      world: {
        currentRegionId: REGION_ROUTE[0]!.id,
        currentRegionIndex: 0,
        random: {
          schemaVersion: 1,
          seed: "gate-g-seed",
          state: 1,
          cursor: 0,
        },
        regionProgress: [],
      },
      mira: null,
      buildTags: ["antidote"],
      keyEvents: [],
    },
  };
}

describe("Gate G full-route regression", () => {
  it("save/reloads every region without leaking procedural state", async () => {
    const repository = new SaveRepository(new GateGStorage());
    let state = gateState();

    for (const [index, region] of REGION_ROUTE.entries()) {
      const progress = createRegionProgress(
        state.run!.seed,
        index,
        [`resource.region-${index}`],
        [`threat.region-${index}`],
      );
      state.run!.world.currentRegionIndex = index;
      state.run!.world.currentRegionId = region.id;
      state.run!.world.regionProgress = [
        ...(state.run!.world.regionProgress ?? []),
        progress,
      ];
      await repository.save(state);
      state = (await repository.load()).state!;

      expect(state.run?.world.currentRegionId).toBe(region.id);
      expect(state.run?.world.regionProgress?.[index]).toEqual(progress);
      expect(
        state.run?.world.regionProgress
          ?.filter((entry) => entry.regionId !== region.id)
          .some((entry) =>
            entry.gatheredResourceIds.includes(`resource.region-${index}`),
          ),
      ).toBe(false);
    }

    const progress = state.run!.world.regionProgress!;
    expect(new Set(progress.map((entry) => entry.seed)).size).toBe(3);

    const detached = (await repository.load()).state!;
    detached.run!.world.regionProgress![0]!.gatheredResourceIds.push(
      "resource.unsaved-mutation",
    );
    expect(
      (await repository.load()).state?.run?.world.regionProgress?.[0]
        ?.gatheredResourceIds,
    ).not.toContain("resource.unsaved-mutation");
  });

  it("keeps route choice deterministic through Drowned Vault and its ending", () => {
    const state = gateState();
    const progress = REGION_ROUTE.map((_, index) =>
      createRegionProgress(state.run!.seed, index),
    );
    const keyEvents = ["chose_sunken_archive_cure"];
    const consequence = resolveRouteConsequence({
      runSeed: state.run!.seed,
      regionProgress: progress,
      buildTags: ["antidote"],
      keyEvents,
      miraRecruited: false,
    });
    expect(consequence.caveVariantId).toBe("cave.drowned_vault");

    const inventory = new Inventory(itemRegistry);
    const cave = new MiniCaveController(
      inventory,
      consequence.caveVariantId,
      consequence.entryReward,
    );
    cave.advance();
    cave.advance();
    cave.advance();
    expect(cave.riskSummary({
      health: 100,
      nourishment: 100,
      arrows: 5,
      bandages: 1,
      antidotes: 1,
    }).bossEnemyId).toBe("enemy.bog_colossus");
    expect(
      resolveCampaignEnding({
        keyEvents,
        bossEnemyId: cave.bossEnemyId,
      }).id,
    ).toBe("mire-healer");

    const encounterInput = {
      runSeed: state.run!.seed,
      fromRegionIndex: 1,
      routeId: "safe" as const,
    };
    expect(travelEncounter(encounterInput)).toEqual(
      travelEncounter(encounterInput),
    );
  });
});

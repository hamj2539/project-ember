import { itemRegistry } from "../data/itemRegistry";
import { Inventory, type ItemAmount } from "../domain/inventory";
import {
  type ChronicleEntry,
  type GameSaveData,
  type SaveRepository,
} from "../infrastructure/saveRepository";

export interface VictoryContext {
  remainingHealth: number;
  loot: readonly ItemAmount[];
  relicIds: readonly string[];
  spent: {
    arrows: number;
    bandages: number;
    poisonCoatings: number;
  };
}

export interface VictorySummary {
  loopNumber: number;
  buildTags: readonly string[];
  miraRecruited: boolean;
  loot: readonly ItemAmount[];
  gameMinutes: number;
}

export class VictoryCoordinator {
  static readonly VICTORY_EMBER_REWARD = 5;

  constructor(
    private readonly repository: SaveRepository,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async completeVictory(
    state: GameSaveData,
    context: VictoryContext,
  ): Promise<VictorySummary> {
    if (state.run === null || state.run.status !== "active") {
      throw new Error("Only an active run can complete a victory");
    }
    const inventory = new Inventory(itemRegistry);
    inventory.restore(state.run.player.inventory);
    const lootResult = inventory.transact([], context.loot);
    if (!lootResult.ok) {
      throw new Error("Victory loot does not fit in the saved inventory");
    }
    for (const [itemId, amount] of [
      ["item.arrow", context.spent.arrows],
      ["item.bandage", context.spent.bandages],
      ["item.poison_coating", context.spent.poisonCoatings],
    ] as const) {
      if (amount > 0) inventory.remove(itemId, amount);
    }
    const createdAt = this.now();
    const keyEvents = [...(state.run.keyEvents ?? [])];
    if (!keyEvents.includes("defeated_spider_matriarch")) {
      keyEvents.push("defeated_spider_matriarch");
    }
    const chronicle: ChronicleEntry = {
      id: `chronicle.${state.run.runId}`,
      runId: state.run.runId,
      loopNumber: state.meta.loopNumber,
      causeOfDeathId: "outcome.spider_matriarch_defeated",
      buildTags: [...(state.run.buildTags ?? [])],
      miraRecruited: state.run.mira?.status === "recruited",
      keyEvents,
      gameMinutes: state.run.gameMinutes,
      createdAt,
    };
    const victoryState: GameSaveData = {
      ...structuredClone(state),
      savedAt: createdAt,
      meta: {
        ...structuredClone(state.meta),
        chronicles: [...(state.meta.chronicles ?? []), chronicle],
        discoveredRelicIds: [
          ...new Set([
            ...(state.meta.discoveredRelicIds ?? []),
            ...context.relicIds,
          ]),
        ],
      },
      run: {
        ...structuredClone(state.run),
        status: "victory",
        player: {
          ...structuredClone(state.run.player),
          health: context.remainingHealth,
          inventory: inventory.snapshot().map((stack) => ({ ...stack })),
        },
        keyEvents,
      },
    };
    await this.repository.save(victoryState);
    return {
      loopNumber: state.meta.loopNumber,
      buildTags: [...chronicle.buildTags],
      miraRecruited: chronicle.miraRecruited,
      loot: context.loot.map((item) => ({ ...item })),
      gameMinutes: chronicle.gameMinutes,
    };
  }

  async prepareNextLoop(): Promise<GameSaveData> {
    const loaded = await this.repository.load();
    if (loaded.state?.run?.status !== "victory") {
      throw new Error("No victorious run is ready to close");
    }
    const next: GameSaveData = {
      ...structuredClone(loaded.state),
      savedAt: this.now(),
      meta: {
        ...structuredClone(loaded.state.meta),
        loopNumber: loaded.state.meta.loopNumber + 1,
        ember:
          loaded.state.meta.ember +
          VictoryCoordinator.VICTORY_EMBER_REWARD,
        selectedMemoryId: null,
      },
      run: null,
    };
    await this.repository.save(next);
    return next;
  }
}

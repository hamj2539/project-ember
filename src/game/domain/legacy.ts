import type { GameSaveData } from "../infrastructure/saveRepository";
import { SeededRandom } from "../infrastructure/seededRandom";

export type StartingMemoryId =
  | "memory.survivors_pack"
  | "memory.hunters_instinct";

export interface StartingMemoryDefinition {
  id: StartingMemoryId;
  name: string;
  intent: string;
  unlockCost: number;
  startingItems: readonly { itemId: string; amount: number }[];
  clueTags: readonly string[];
}

export const STARTING_MEMORIES: readonly StartingMemoryDefinition[] = [
  {
    id: "memory.survivors_pack",
    name: "Survivor’s Pack",
    intent: "เริ่มมั่นคงขึ้นด้วยอาหารและอุปกรณ์รักษา",
    unlockCost: 2,
    startingItems: [
      { itemId: "item.berry", amount: 3 },
      { itemId: "item.bandage", amount: 1 },
      { itemId: "item.wood", amount: 2 },
    ],
    clueTags: ["supply"],
  },
  {
    id: "memory.hunters_instinct",
    name: "Hunter’s Instinct",
    intent: "เห็นร่องรอยสัตว์และพิษเร็วขึ้น แต่ยังต้องสร้างอาวุธเอง",
    unlockCost: 2,
    startingItems: [{ itemId: "item.arrow", amount: 3 }],
    clueTags: ["animal_clue", "venom_clue"],
  },
];

export interface MemorySelectionResult {
  state: GameSaveData;
  memory: StartingMemoryDefinition;
  spentEmber: number;
}

export class LegacyController {
  static readonly DEATH_EMBER_REWARD = 3;

  ensureMemoryChoiceAvailable(state: GameSaveData): GameSaveData {
    const unlocked = state.meta.unlockedMemoryIds ?? [];
    const cheapestUnlock = Math.min(
      ...STARTING_MEMORIES.map((memory) => memory.unlockCost),
    );
    if (unlocked.length > 0 || state.meta.ember >= cheapestUnlock) {
      return state;
    }
    return {
      ...structuredClone(state),
      savedAt: new Date().toISOString(),
      meta: {
        ...structuredClone(state.meta),
        ember: cheapestUnlock,
      },
    };
  }

  selectMemoryAndStartRun(
    state: GameSaveData,
    memoryId: StartingMemoryId,
    seed: string,
  ): MemorySelectionResult {
    if (state.run !== null) {
      throw new Error("Starting Memory can only be chosen before a run");
    }
    const definition = STARTING_MEMORIES.find((memory) => memory.id === memoryId);
    if (definition === undefined) {
      throw new Error(`Unknown Starting Memory: ${memoryId}`);
    }
    const unlocked = new Set(state.meta.unlockedMemoryIds ?? []);
    const unlockRequired = !unlocked.has(memoryId);
    const spentEmber = unlockRequired ? definition.unlockCost : 0;
    if (state.meta.ember < spentEmber) {
      throw new Error("Not enough Ember to unlock this Starting Memory");
    }
    unlocked.add(memoryId);
    const random = new SeededRandom(seed);
    const next: GameSaveData = {
      ...structuredClone(state),
      savedAt: new Date().toISOString(),
      meta: {
        ...structuredClone(state.meta),
        ember: state.meta.ember - spentEmber,
        unlockedMemoryIds: [...unlocked],
        selectedMemoryId: memoryId,
      },
      run: {
        runId: `run-loop-${state.meta.loopNumber}`,
        seed,
        status: "active",
        gameMinutes: 8 * 60,
        player: {
          coordinate: { x: 7, y: 12 },
          health: 100,
          nourishment: 100,
          inventory: definition.startingItems.map((item) => ({ ...item })),
        },
        world: {
          currentRegionId: "region.temperate_forest",
          random: { ...random.snapshot },
        },
        mira: null,
        buildTags: [...definition.clueTags],
        keyEvents: [`selected_${memoryId}`],
      },
    };
    return {
      state: next,
      memory: {
        ...definition,
        startingItems: definition.startingItems.map((item) => ({ ...item })),
        clueTags: [...definition.clueTags],
      },
      spentEmber,
    };
  }
}

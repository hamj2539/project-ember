import type { GameSaveData } from "../infrastructure/saveRepository";
import { SeededRandom } from "../infrastructure/seededRandom";
import {
  campaignEndingIdFromEvents,
  type CampaignEnding,
} from "./storyCampaign";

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

export interface LegacyBoon {
  endingId: CampaignEnding["id"];
  name: string;
  items: readonly { itemId: string; amount: number }[];
}

export function legacyBoonForState(state: GameSaveData): LegacyBoon | null {
  const endingId = campaignEndingIdFromEvents(
    state.meta.chronicles?.at(-1)?.keyEvents ?? [],
  );
  if (endingId === null) return null;
  const boons: Record<CampaignEnding["id"], Omit<LegacyBoon, "endingId">> = {
    "mire-healer": {
      name: "Clean Water",
      items: [{ itemId: "item.mire_antidote", amount: 1 }],
    },
    "vault-scavenger": {
      name: "Recovered Kit",
      items: [
        { itemId: "item.arrow", amount: 2 },
        { itemId: "item.bandage", amount: 1 },
      ],
    },
    "ember-bearer": {
      name: "Ember Edge",
      items: [{ itemId: "item.sharpening_oil", amount: 1 }],
    },
    "ashen-oath": {
      name: "Hunter's Token",
      items: [{ itemId: "item.wolf_fang", amount: 1 }],
    },
    loopbreaker: {
      name: "Root's Mercy",
      items: [{ itemId: "item.berry", amount: 2 }],
    },
  };
  return { endingId, ...boons[endingId] };
}

export function createLoopSeed(
  loopNumber: number,
  campaignSeed = "legacy",
): string {
  if (!Number.isInteger(loopNumber) || loopNumber < 1) {
    throw new Error("Loop number must be a positive integer");
  }
  if (campaignSeed.length === 0) {
    throw new Error("Campaign seed cannot be empty");
  }
  return `ember-${campaignSeed}-loop-${loopNumber}`;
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
    const legacyBoon = legacyBoonForState(state);
    const startingItems = [
      ...definition.startingItems.map((item) => ({ ...item })),
      ...(legacyBoon?.items.map((item) => ({ ...item })) ?? []),
    ];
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
          inventory: startingItems,
        },
        world: {
          currentRegionId: "region.temperate_forest",
          random: { ...random.snapshot },
        },
        mira: null,
        buildTags: [...definition.clueTags],
        keyEvents: [
          `selected_${memoryId}`,
          ...(legacyBoon === null
            ? []
            : [`claimed_legacy_boon_${legacyBoon.endingId}`]),
        ],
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

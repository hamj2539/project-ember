import type { GameSaveData, LegacyEcho } from "../infrastructure/saveRepository";
import { itemRegistry } from "../data/itemRegistry";
import { SeededRandom } from "../infrastructure/seededRandom";
import type { InventoryStack } from "./inventory";
import type { ItemRarity } from "./items";

const ECHO_RARITY_RULES: Record<
  ItemRarity,
  { weight: number; maxAmount: number }
> = {
  common: { weight: 5, maxAmount: 5 },
  uncommon: { weight: 3, maxAmount: 2 },
  rare: { weight: 1, maxAmount: 1 },
};

export class EchoController {
  recordFromDeadRun(state: GameSaveData): LegacyEcho | null {
    if (state.run === null) return null;
    const candidates = state.run.player.inventory.filter(
      (stack) => stack.amount > 0 && itemRegistry.has(stack.itemId),
    );
    const random = new SeededRandom(
      `echo:${state.run.seed}:${state.run.runId}`,
    );
    const lost =
      candidates.length === 0
        ? undefined
        : random.weightedPick(
            candidates.map((stack) => ({
              value: stack,
              weight: ECHO_RARITY_RULES[itemRegistry.get(stack.itemId).rarity]
                .weight,
            })),
          );
    return {
      id: `echo.${state.run.runId}`,
      sourceRunId: state.run.runId,
      sourceLoop: state.meta.loopNumber,
      buildTags: [...(state.run.buildTags ?? [])],
      item: lost === undefined ? null : rollEchoAmount(lost, random),
      seenInLoop: null,
    };
  }

  findSpawnable(state: GameSaveData): LegacyEcho | null {
    if (state.run === null) return null;
    return (
      [...(state.meta.echoes ?? [])]
        .reverse()
        .find(
          (echo) =>
            echo.seenInLoop === null &&
            state.meta.loopNumber > echo.sourceLoop &&
            state.meta.loopNumber <= echo.sourceLoop + 2,
        ) ?? null
    );
  }

  inspectAndConsume(
    state: GameSaveData,
    echoId: string,
  ): { state: GameSaveData; echo: LegacyEcho; text: string } {
    const index = (state.meta.echoes ?? []).findIndex((echo) => echo.id === echoId);
    if (state.run === null || index < 0) {
      throw new Error("Echo is not available");
    }
    const echo = state.meta.echoes![index]!;
    if (echo.seenInLoop !== null) {
      throw new Error("Echo was already seen");
    }
    const echoes = state.meta.echoes!.map((entry, entryIndex) =>
      entryIndex === index
        ? { ...entry, seenInLoop: state.meta.loopNumber }
        : structuredClone(entry),
    );
    const recoveredEcho: LegacyEcho = {
      ...structuredClone(echo),
      item: normalizeSavedEchoItem(echo),
    };
    const build =
      recoveredEcho.buildTags.length > 0
        ? recoveredEcho.buildTags.join(" + ")
        : "unknown build";
    const itemText =
      recoveredEcho.item === null
        ? "เหลือเพียงร่องรอย"
        : `พบ [${itemRegistry.get(recoveredEcho.item.itemId).rarity.toUpperCase()}] ${recoveredEcho.item.itemId.replace("item.", "")} ×${recoveredEcho.item.amount}`;
    return {
      state: {
        ...structuredClone(state),
        savedAt: new Date().toISOString(),
        meta: { ...structuredClone(state.meta), echoes },
      },
      echo: recoveredEcho,
      text: `ECHO จาก LOOP ${recoveredEcho.sourceLoop} • ${build}\n${itemText}`,
    };
  }
}

function rollEchoAmount(
  stack: InventoryStack,
  random: SeededRandom,
): InventoryStack {
  const rule = ECHO_RARITY_RULES[itemRegistry.get(stack.itemId).rarity];
  return {
    itemId: stack.itemId,
    amount: random.integer(1, Math.min(stack.amount, rule.maxAmount)),
  };
}

function normalizeSavedEchoItem(echo: LegacyEcho): InventoryStack | null {
  if (echo.item === null) {
    return null;
  }
  const definition = itemRegistry.get(echo.item.itemId);
  const maxAmount = ECHO_RARITY_RULES[definition.rarity].maxAmount;
  if (echo.item.amount <= maxAmount) {
    return { ...echo.item };
  }
  return rollEchoAmount(
    echo.item,
    new SeededRandom(`echo-migration:${echo.id}`),
  );
}

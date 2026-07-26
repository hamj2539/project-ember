import type { GameClock } from "../domain/gameClock";
import type { Inventory, ItemAmount } from "../domain/inventory";
import type {
  CraftingStation,
  RecipeRegistry,
} from "../domain/recipes";

export interface CraftContext {
  station: CraftingStation;
  npcTags: readonly string[];
  knownBlueprintIds?: readonly string[];
  ingredientOverrides?: readonly ItemAmount[];
}

export interface CraftedEvent {
  type: "crafted";
  recipeId: string;
  consumed: readonly { itemId: string; amount: number }[];
  produced: readonly { itemId: string; amount: number }[];
  minutesAdvanced: number;
}

export type CraftResult =
  | { ok: true; event: CraftedEvent }
  | {
      ok: false;
      reason:
        | "wrong-station"
        | "missing-npc-tag"
        | "missing-blueprint"
        | "missing-material"
        | "capacity"
        | "paused";
      message: string;
    };

export class CraftingController {
  constructor(
    private readonly recipes: RecipeRegistry,
    private readonly inventory: Inventory,
    private readonly clock: GameClock,
  ) {}

  craft(recipeId: string, context: CraftContext): CraftResult {
    const recipe = this.recipes.get(recipeId);
    if (context.station !== recipe.station) {
      return {
        ok: false,
        reason: "wrong-station",
        message: `ต้องใช้สถานี ${recipe.station}`,
      };
    }
    const missingNpcTag = recipe.requiredNpcTags?.find(
      (tag) => !context.npcTags.includes(tag),
    );
    if (missingNpcTag !== undefined) {
      return {
        ok: false,
        reason: "missing-npc-tag",
        message: `ต้องการผู้ช่วยที่มีความสามารถ ${missingNpcTag}`,
      };
    }
    if (
      recipe.requiredBlueprintId !== undefined &&
      !context.knownBlueprintIds?.includes(recipe.requiredBlueprintId)
    ) {
      return {
        ok: false,
        reason: "missing-blueprint",
        message: "ยังไม่รู้ Blueprint นี้",
      };
    }
    if (this.clock.isPaused) {
      return { ok: false, reason: "paused", message: "เกมกำลังหยุดชั่วคราว" };
    }

    const ingredients =
      context.ingredientOverrides?.map((item) => ({ ...item })) ??
      recipe.ingredients;
    const transaction = this.inventory.transact(ingredients, recipe.outputs);
    if (!transaction.ok) {
      return transaction.reason === "capacity"
        ? { ok: false, reason: "capacity", message: "กระเป๋าไม่มีพื้นที่พอ" }
        : { ok: false, reason: "missing-material", message: "วัตถุดิบไม่เพียงพอ" };
    }

    this.clock.advance(recipe.gameMinutes, "craft");
    return {
      ok: true,
      event: {
        type: "crafted",
        recipeId: recipe.id,
        consumed: ingredients.map((ingredient) => ({ ...ingredient })),
        produced: recipe.outputs.map((output) => ({ ...output })),
        minutesAdvanced: recipe.gameMinutes,
      },
    };
  }
}

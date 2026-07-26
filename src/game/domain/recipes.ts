import type { ItemAmount } from "./inventory";
import type { ItemRegistry } from "./items";

export type CraftingStation = "field" | "workbench" | "alchemy";

export interface RecipeDefinition {
  id: string;
  name: string;
  station: CraftingStation;
  ingredients: ItemAmount[];
  outputs: ItemAmount[];
  gameMinutes: number;
  requiredNpcTags?: string[];
  requiredBlueprintId?: string;
  tags: string[];
}

const STATIONS: readonly CraftingStation[] = ["field", "workbench", "alchemy"];

export class RecipeRegistry {
  private readonly definitions = new Map<string, RecipeDefinition>();

  constructor(
    rawDefinitions: readonly unknown[],
    itemRegistry: ItemRegistry,
  ) {
    for (const rawDefinition of rawDefinitions) {
      const definition = validateRecipeDefinition(rawDefinition, itemRegistry);
      if (this.definitions.has(definition.id)) {
        throw new Error(`Duplicate recipe ID: ${definition.id}`);
      }
      this.definitions.set(definition.id, definition);
    }
  }

  get(recipeId: string): Readonly<RecipeDefinition> {
    const definition = this.definitions.get(recipeId);
    if (definition === undefined) {
      throw new Error(`Unknown recipe ID: ${recipeId}`);
    }
    return definition;
  }

  get size(): number {
    return this.definitions.size;
  }

  all(): readonly RecipeDefinition[] {
    return [...this.definitions.values()].map((recipe) => ({
      ...recipe,
      ingredients: recipe.ingredients.map((item) => ({ ...item })),
      outputs: recipe.outputs.map((item) => ({ ...item })),
      requiredNpcTags: recipe.requiredNpcTags
        ? [...recipe.requiredNpcTags]
        : undefined,
      tags: [...recipe.tags],
    }));
  }

  availableForNpcTags(npcTags: readonly string[]): readonly RecipeDefinition[] {
    return [...this.definitions.values()].filter(
      (recipe) =>
        recipe.requiredNpcTags === undefined ||
        recipe.requiredNpcTags.every((tag) => npcTags.includes(tag)),
    );
  }
}

function validateItemAmounts(value: unknown, itemRegistry: ItemRegistry): ItemAmount[] {
  if (!Array.isArray(value)) {
    throw new Error("Recipe item amounts must be an array");
  }
  return value.map((entry) => {
    if (
      typeof entry !== "object" ||
      entry === null ||
      typeof (entry as Record<string, unknown>).itemId !== "string" ||
      !Number.isInteger((entry as Record<string, unknown>).amount) ||
      ((entry as Record<string, unknown>).amount as number) <= 0
    ) {
      throw new Error("Invalid recipe item amount");
    }
    const itemId = (entry as Record<string, unknown>).itemId as string;
    itemRegistry.get(itemId);
    return {
      itemId,
      amount: (entry as Record<string, unknown>).amount as number,
    };
  });
}

function validateRecipeDefinition(
  value: unknown,
  itemRegistry: ItemRegistry,
): RecipeDefinition {
  if (typeof value !== "object" || value === null) {
    throw new Error("Recipe definition must be an object");
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    !candidate.id.startsWith("recipe.") ||
    typeof candidate.name !== "string" ||
    !STATIONS.includes(candidate.station as CraftingStation) ||
    !Number.isInteger(candidate.gameMinutes) ||
    (candidate.gameMinutes as number) <= 0 ||
    !Array.isArray(candidate.tags) ||
    !candidate.tags.every((tag) => typeof tag === "string") ||
    (candidate.requiredNpcTags !== undefined &&
      (!Array.isArray(candidate.requiredNpcTags) ||
        !candidate.requiredNpcTags.every((tag) => typeof tag === "string"))) ||
    (candidate.requiredBlueprintId !== undefined &&
      typeof candidate.requiredBlueprintId !== "string")
  ) {
    throw new Error(`Invalid recipe definition: ${String(candidate.id ?? "unknown")}`);
  }

  return {
    id: candidate.id,
    name: candidate.name,
    station: candidate.station as CraftingStation,
    ingredients: validateItemAmounts(candidate.ingredients, itemRegistry),
    outputs: validateItemAmounts(candidate.outputs, itemRegistry),
    gameMinutes: candidate.gameMinutes as number,
    requiredNpcTags:
      candidate.requiredNpcTags === undefined
        ? undefined
        : [...candidate.requiredNpcTags] as string[],
    requiredBlueprintId: candidate.requiredBlueprintId as string | undefined,
    tags: [...candidate.tags] as string[],
  };
}

export type ItemType =
  | "resource"
  | "food"
  | "tool"
  | "weapon"
  | "consumable"
  | "quest";
export type ItemRarity = "common" | "uncommon" | "rare";

export interface ItemDefinition {
  id: string;
  name: string;
  type: ItemType;
  rarity: ItemRarity;
  stackSize: number;
  slots: 1 | 2;
  tags: string[];
  description: string;
}

const ITEM_TYPES: readonly ItemType[] = [
  "resource",
  "food",
  "tool",
  "weapon",
  "consumable",
  "quest",
];
const ITEM_RARITIES: readonly ItemRarity[] = ["common", "uncommon", "rare"];

export class ItemRegistry {
  private readonly definitions = new Map<string, ItemDefinition>();

  constructor(rawDefinitions: readonly unknown[]) {
    for (const rawDefinition of rawDefinitions) {
      const definition = validateItemDefinition(rawDefinition);
      if (this.definitions.has(definition.id)) {
        throw new Error(`Duplicate item ID: ${definition.id}`);
      }
      this.definitions.set(definition.id, definition);
    }
  }

  get(itemId: string): Readonly<ItemDefinition> {
    const definition = this.definitions.get(itemId);
    if (definition === undefined) {
      throw new Error(`Unknown item ID: ${itemId}`);
    }
    return definition;
  }

  has(itemId: string): boolean {
    return this.definitions.has(itemId);
  }

  get size(): number {
    return this.definitions.size;
  }
}

function validateItemDefinition(value: unknown): ItemDefinition {
  if (typeof value !== "object" || value === null) {
    throw new Error("Item definition must be an object");
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    !candidate.id.startsWith("item.") ||
    typeof candidate.name !== "string" ||
    !ITEM_TYPES.includes(candidate.type as ItemType) ||
    !ITEM_RARITIES.includes(candidate.rarity as ItemRarity) ||
    !Number.isInteger(candidate.stackSize) ||
    (candidate.stackSize as number) <= 0 ||
    (candidate.slots !== 1 && candidate.slots !== 2) ||
    !Array.isArray(candidate.tags) ||
    !candidate.tags.every((tag) => typeof tag === "string") ||
    typeof candidate.description !== "string"
  ) {
    throw new Error(`Invalid item definition: ${String(candidate.id ?? "unknown")}`);
  }
  return {
    id: candidate.id,
    name: candidate.name,
    type: candidate.type as ItemType,
    rarity: candidate.rarity as ItemRarity,
    stackSize: candidate.stackSize as number,
    slots: candidate.slots,
    tags: [...candidate.tags] as string[],
    description: candidate.description,
  };
}

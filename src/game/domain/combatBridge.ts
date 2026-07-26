import type { InventoryStack } from "./inventory";

export interface TacticalLoadout {
  health: number;
  weaponId: "item.sword" | "item.bow";
  arrows: number;
  bandages: number;
  coatingCharges: number;
  poisonCoatings: number;
  sharpeningCharges: number;
  sharpeningOils: number;
  antidotes: number;
}

export function createTacticalLoadout(
  inventory: readonly InventoryStack[],
  health = 100,
  preferredWeaponId?: TacticalLoadout["weaponId"],
): TacticalLoadout {
  const quantity = (itemId: string): number =>
    inventory
      .filter((stack) => stack.itemId === itemId)
      .reduce((total, stack) => total + stack.amount, 0);
  const arrows = quantity("item.arrow");
  const bowReady = quantity("item.bow") > 0 && arrows > 0;
  const bowEquipped =
    bowReady &&
    (preferredWeaponId === undefined || preferredWeaponId === "item.bow");
  const poisonCoatings =
    bowEquipped && quantity("item.poison_coating") > 0 ? 1 : 0;
  const sharpeningOils =
    !bowEquipped && quantity("item.sharpening_oil") > 0 ? 1 : 0;
  return {
    health,
    weaponId: bowEquipped ? "item.bow" : "item.sword",
    arrows,
    bandages: quantity("item.bandage"),
    coatingCharges: poisonCoatings * 3,
    poisonCoatings,
    sharpeningCharges: sharpeningOils * 3,
    sharpeningOils,
    antidotes: quantity("item.mire_antidote"),
  };
}

export function calculateCombatConsumption(
  initial: Pick<
    TacticalLoadout,
    | "arrows"
    | "bandages"
    | "poisonCoatings"
    | "sharpeningOils"
    | "antidotes"
  >,
  remaining: { arrows: number; bandages: number; antidotes: number },
): {
  arrows: number;
  bandages: number;
  poisonCoatings: number;
  sharpeningOils: number;
  antidotes: number;
} {
  return {
    arrows: Math.max(0, initial.arrows - remaining.arrows),
    bandages: Math.max(0, initial.bandages - remaining.bandages),
    poisonCoatings: initial.poisonCoatings,
    sharpeningOils: initial.sharpeningOils,
    antidotes: Math.max(0, initial.antidotes - remaining.antidotes),
  };
}

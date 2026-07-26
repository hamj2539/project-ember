import type { InventoryStack } from "./inventory";

export interface TacticalLoadout {
  health: number;
  weaponId: "item.sword" | "item.bow";
  arrows: number;
  bandages: number;
  coatingCharges: number;
  poisonCoatings: number;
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
  return {
    health,
    weaponId: bowEquipped ? "item.bow" : "item.sword",
    arrows,
    bandages: quantity("item.bandage"),
    coatingCharges: poisonCoatings * 3,
    poisonCoatings,
  };
}

export function calculateCombatConsumption(
  initial: Pick<TacticalLoadout, "arrows" | "bandages" | "poisonCoatings">,
  remaining: { arrows: number; bandages: number },
): { arrows: number; bandages: number; poisonCoatings: number } {
  return {
    arrows: Math.max(0, initial.arrows - remaining.arrows),
    bandages: Math.max(0, initial.bandages - remaining.bandages),
    poisonCoatings: initial.poisonCoatings,
  };
}

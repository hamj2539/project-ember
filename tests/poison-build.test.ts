import { describe, expect, it } from "vitest";
import rawItems from "../src/game/data/items.json";
import { Equipment } from "../src/game/domain/combat";
import { Inventory } from "../src/game/domain/inventory";
import { ItemRegistry } from "../src/game/domain/items";
import {
  PoisonBuild,
  resolvePoisonTurnEnd,
  validatePoisonedUnitState,
} from "../src/game/domain/poison";

const items = new ItemRegistry(rawItems);

function setup(): {
  inventory: Inventory;
  equipment: Equipment;
  poison: PoisonBuild;
} {
  const inventory = new Inventory(items);
  const equipment = new Equipment(inventory, items);
  return {
    inventory,
    equipment,
    poison: new PoisonBuild(inventory, equipment),
  };
}

describe("Poison Coating", () => {
  it("can only be applied to an equipped Bow and consumes the item", () => {
    const { inventory, equipment, poison } = setup();
    inventory.add("item.poison_coating", 1);
    expect(poison.applyCoating()).toMatchObject({
      ok: false,
      reason: "bow-not-equipped",
    });
    inventory.add("item.bow", 1);
    equipment.equip("item.bow");
    expect(poison.applyCoating()).toEqual({ ok: true, charges: 3 });
    expect(inventory.quantity("item.poison_coating")).toBe(0);
  });

  it("adds capped Poison stacks and spends one coating charge per Bow hit", () => {
    const { inventory, equipment, poison } = setup();
    inventory.add("item.bow", 1);
    inventory.add("item.poison_coating", 1);
    equipment.equip("item.bow");
    poison.applyCoating();
    expect(poison.applyPoisonFromBowHit(2)).toMatchObject({
      appliedStacks: 1,
      currentStacks: 3,
      chargesRemaining: 2,
    });
    expect(poison.applyPoisonFromBowHit(3)).toMatchObject({
      appliedStacks: 0,
      currentStacks: 3,
      chargesRemaining: 1,
    });
  });
});

describe("Poison turn-end damage", () => {
  it("deals damage based on stacks and then decays one stack", () => {
    expect(
      resolvePoisonTurnEnd({ unitId: "enemy.spider", health: 20, poisonStacks: 3 }),
    ).toEqual({ damage: 6, remainingHealth: 14, remainingStacks: 2 });
  });

  it("never reduces health or stacks below zero", () => {
    expect(
      resolvePoisonTurnEnd({ unitId: "enemy.spider", health: 1, poisonStacks: 1 }),
    ).toEqual({ damage: 2, remainingHealth: 0, remainingStacks: 0 });
  });
});

describe("Venomous Heart rule modifier", () => {
  it("raises the stack cap and reduces healing received", () => {
    const { poison } = setup();
    expect(poison.maxPoisonStacks).toBe(3);
    expect(poison.healingReceivedMultiplier).toBe(1);
    poison.setVenomousHeartActive(true);
    expect(poison.maxPoisonStacks).toBe(5);
    expect(poison.healingReceivedMultiplier).toBe(0.75);
  });
});

describe("Poison status persistence", () => {
  it("round-trips build and unit state as plain JSON data", () => {
    const { inventory, equipment, poison } = setup();
    inventory.add("item.bow", 1);
    inventory.add("item.poison_coating", 1);
    equipment.equip("item.bow");
    poison.setVenomousHeartActive(true);
    poison.applyCoating();
    poison.applyPoisonFromBowHit(0);

    const serializedBuild = JSON.parse(JSON.stringify(poison.snapshot)) as unknown;
    const restored = new PoisonBuild(
      inventory,
      equipment,
      serializedBuild as ReturnType<typeof poisonSnapshotShape>,
    );
    expect(restored.snapshot).toEqual(poison.snapshot);

    const unit = { unitId: "enemy.spider", health: 12, poisonStacks: 4 };
    const serializedUnit = JSON.parse(JSON.stringify(unit)) as typeof unit;
    expect(validatePoisonedUnitState(serializedUnit)).toEqual(unit);
  });
});

function poisonSnapshotShape(): {
  schemaVersion: 1;
  coatingCharges: number;
  venomousHeartActive: boolean;
} {
  return { schemaVersion: 1, coatingCharges: 0, venomousHeartActive: false };
}

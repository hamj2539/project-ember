import { describe, expect, it } from "vitest";
import rawItems from "../src/game/data/items.json";
import { CombatLoadout, Equipment } from "../src/game/domain/combat";
import { Inventory } from "../src/game/domain/inventory";
import { ItemRegistry } from "../src/game/domain/items";

const items = new ItemRegistry(rawItems);

function setup(): {
  inventory: Inventory;
  equipment: Equipment;
  combat: CombatLoadout;
} {
  const inventory = new Inventory(items);
  const equipment = new Equipment(inventory, items);
  return { inventory, equipment, combat: new CombatLoadout(inventory, equipment) };
}

describe("equipment slot", () => {
  it("equips only an owned Sword or Bow", () => {
    const { inventory, equipment } = setup();
    expect(equipment.equip("item.sword")).toEqual({ ok: false, reason: "not-owned" });
    inventory.add("item.sword", 1);
    expect(equipment.equip("item.sword")).toEqual({ ok: true });
    expect(equipment.equippedWeaponId).toBe("item.sword");
    inventory.add("item.bandage", 1);
    expect(equipment.equip("item.bandage")).toEqual({ ok: false, reason: "not-weapon" });
  });
});

describe("Sword identity", () => {
  it("attacks only at range one without spending ammo", () => {
    const { inventory, equipment, combat } = setup();
    inventory.add("item.sword", 1);
    equipment.equip("item.sword");
    const target = { id: "enemy", coordinate: { x: 2, y: 1 } };
    expect(combat.attack({ x: 1, y: 1 }, target, [target])).toMatchObject({
      ok: true,
      weaponId: "item.sword",
      ammoSpent: 0,
    });
    combat.startTurn();
    expect(
      combat.attack(
        { x: 0, y: 0 },
        { id: "far", coordinate: { x: 2, y: 0 } },
        [],
      ),
    ).toMatchObject({ ok: false, reason: "out-of-range" });
  });

  it("can spend one AP to Guard", () => {
    const { inventory, equipment, combat } = setup();
    inventory.add("item.sword", 1);
    equipment.equip("item.sword");
    expect(combat.guard()).toEqual({ ok: true, type: "guard", remainingAp: 1 });
    expect(combat.isGuarded).toBe(true);
  });
});

describe("Bow identity", () => {
  it("fires at range two through five and consumes one Arrow", () => {
    const { inventory, equipment, combat } = setup();
    inventory.add("item.bow", 1);
    inventory.add("item.arrow", 2);
    equipment.equip("item.bow");
    const target = { id: "enemy", coordinate: { x: 5, y: 0 } };
    expect(combat.attack({ x: 0, y: 0 }, target, [target])).toMatchObject({
      ok: true,
      weaponId: "item.bow",
      ammoSpent: 1,
    });
    expect(inventory.quantity("item.arrow")).toBe(1);
  });

  it("cannot fire with no Arrow or while any hostile is adjacent", () => {
    const { inventory, equipment, combat } = setup();
    inventory.add("item.bow", 1);
    equipment.equip("item.bow");
    const distant = { id: "distant", coordinate: { x: 3, y: 0 } };
    expect(combat.attack({ x: 0, y: 0 }, distant, [distant])).toMatchObject({
      ok: false,
      reason: "no-ammo",
    });
    inventory.add("item.arrow", 1);
    const adjacent = { id: "adjacent", coordinate: { x: 0, y: 1 } };
    expect(combat.attack({ x: 0, y: 0 }, distant, [distant, adjacent])).toMatchObject({
      ok: false,
      reason: "hostile-adjacent",
    });
    expect(inventory.quantity("item.arrow")).toBe(1);
  });
});

describe("portrait combat action slots", () => {
  it("exposes exactly three thumb-sized slots in the bottom combat zone", () => {
    const { inventory, equipment, combat } = setup();
    inventory.add("item.bow", 1);
    equipment.equip("item.bow");
    const slots = combat.actionSlots();
    expect(slots.map((slot) => slot.label)).toEqual(["SHOOT", "AIM", "ITEM"]);
    expect(slots).toHaveLength(3);
    for (const slot of slots) {
      expect(slot.width).toBeGreaterThanOrEqual(48);
      expect(slot.height).toBeGreaterThanOrEqual(48);
      expect(slot.y).toBeGreaterThanOrEqual(720);
      expect(slot.y + slot.height).toBeLessThanOrEqual(960);
    }
  });
});

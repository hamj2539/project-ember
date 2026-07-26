import { describe, expect, it } from "vitest";
import rawItems from "../src/game/data/items.json";
import { Inventory } from "../src/game/domain/inventory";
import { ItemRegistry } from "../src/game/domain/items";

const registry = new ItemRegistry(rawItems);

describe("item registry", () => {
  it("loads validated item definitions from JSON", () => {
    expect(registry.size).toBe(16);
    expect(registry.get("item.wood").stackSize).toBe(20);
    expect(registry.get("item.wolf_fang").rarity).toBe("uncommon");
    expect(registry.get("item.sharpening_oil").rarity).toBe("rare");
    expect(registry.get("item.mire_antidote").rarity).toBe("rare");
    expect(() => registry.get("item.unknown")).toThrow("Unknown item ID");
  });
});

describe("transaction-safe inventory", () => {
  it("replaces runtime stacks when restoring a different run", () => {
    const inventory = new Inventory(registry);
    inventory.add("item.wood", 4);
    inventory.restore([
      { itemId: "item.berry", amount: 2 },
      { itemId: "item.bandage", amount: 1 },
    ]);
    expect(inventory.quantity("item.wood")).toBe(0);
    expect(inventory.snapshot()).toEqual([
      { itemId: "item.berry", amount: 2 },
      { itemId: "item.bandage", amount: 1 },
    ]);
  });

  it("merges into existing stacks before opening a new stack", () => {
    const inventory = new Inventory(registry);
    inventory.add("item.wood", 15);
    inventory.add("item.wood", 10);
    expect(inventory.snapshot()).toEqual([
      { itemId: "item.wood", amount: 20 },
      { itemId: "item.wood", amount: 5 },
    ]);
    expect(inventory.usedSlots).toBe(2);
  });

  it("counts bulky items as two slots", () => {
    const inventory = new Inventory(registry);
    expect(inventory.add("item.sword", 1)).toEqual({ ok: true });
    expect(inventory.usedSlots).toBe(2);
  });

  it("rejects a full bag without partially changing existing stacks", () => {
    const inventory = new Inventory(registry, 2);
    inventory.add("item.wood", 19);
    const before = inventory.snapshot();
    expect(inventory.add("item.stone", 21)).toEqual({ ok: false, reason: "capacity" });
    expect(inventory.snapshot()).toEqual(before);
  });

  it("rolls back removal when quantity is insufficient", () => {
    const inventory = new Inventory(registry);
    inventory.add("item.berry", 3);
    const before = inventory.snapshot();
    expect(inventory.remove("item.berry", 4)).toEqual({
      ok: false,
      reason: "insufficient",
    });
    expect(inventory.snapshot()).toEqual(before);
  });

  it("rejects zero, negative, fractional, and unknown quantities or IDs", () => {
    const inventory = new Inventory(registry);
    expect(inventory.add("item.wood", 0)).toEqual({
      ok: false,
      reason: "invalid-quantity",
    });
    expect(inventory.add("item.wood", -1)).toEqual({
      ok: false,
      reason: "invalid-quantity",
    });
    expect(inventory.remove("item.wood", 1.5)).toEqual({
      ok: false,
      reason: "invalid-quantity",
    });
    expect(() => inventory.add("item.missing", 1)).toThrow("Unknown item ID");
    expect(inventory.snapshot()).toEqual([]);
  });
});

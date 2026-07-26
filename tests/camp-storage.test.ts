import { describe, expect, it } from "vitest";
import rawItems from "../src/game/data/items.json";
import { CampStorage } from "../src/game/domain/campStorage";
import { Inventory } from "../src/game/domain/inventory";
import { ItemRegistry } from "../src/game/domain/items";

const items = new ItemRegistry(rawItems);

describe("camp storage", () => {
  it("moves a stack between backpack and camp", () => {
    const backpack = new Inventory(items);
    const camp = new CampStorage(new Inventory(items, 36));
    backpack.add("item.wood", 5);

    expect(camp.deposit(backpack, "item.wood", 4)).toEqual({ ok: true });
    expect(backpack.quantity("item.wood")).toBe(1);
    expect(camp.snapshot).toEqual([{ itemId: "item.wood", amount: 4 }]);

    expect(camp.withdraw(backpack, "item.wood", 2)).toEqual({ ok: true });
    expect(backpack.quantity("item.wood")).toBe(3);
    expect(camp.snapshot).toEqual([{ itemId: "item.wood", amount: 2 }]);
  });

  it("rolls both inventories back when the destination is full", () => {
    const backpack = new Inventory(items);
    const tinyCamp = new CampStorage(new Inventory(items, 1));
    backpack.add("item.sword", 1);
    const before = backpack.snapshot();

    expect(tinyCamp.deposit(backpack, "item.sword", 1)).toEqual({
      ok: false,
      reason: "capacity",
    });
    expect(backpack.snapshot()).toEqual(before);
    expect(tinyCamp.snapshot).toEqual([]);
  });
});

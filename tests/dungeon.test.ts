import { describe, expect, it } from "vitest";
import rawItems from "../src/game/data/items.json";
import {
  MINI_CAVE_ROOMS,
  MiniCaveController,
} from "../src/game/domain/dungeon";
import { Inventory } from "../src/game/domain/inventory";
import { ItemRegistry } from "../src/game/domain/items";

const items = new ItemRegistry(rawItems);

function enterThreshold(capacity = 18): {
  cave: MiniCaveController;
  inventory: Inventory;
} {
  const inventory = new Inventory(items, capacity);
  const cave = new MiniCaveController(inventory);
  cave.advance();
  cave.advance();
  cave.takeOptionalReward();
  return { cave, inventory };
}

describe("mini cave rooms", () => {
  it("contains three-to-five meaningful rooms including all required roles", () => {
    expect(MINI_CAVE_ROOMS.length).toBeGreaterThanOrEqual(3);
    expect(MINI_CAVE_ROOMS.length).toBeLessThanOrEqual(5);
    expect(MINI_CAVE_ROOMS.map((room) => room.type)).toEqual([
      "entrance",
      "spider",
      "optional-reward",
      "threshold",
      "boss",
    ]);
  });

  it("awards poison-build loot through atomic inventory transactions", () => {
    const { cave, inventory } = enterThreshold();
    expect(inventory.quantity("item.venom_gland")).toBe(1);
    expect(inventory.quantity("item.herb")).toBe(2);
    expect(inventory.quantity("item.arrow")).toBe(5);
    expect(cave.lootGained).toEqual([
      { itemId: "item.venom_gland", amount: 1 },
      { itemId: "item.herb", amount: 2 },
      { itemId: "item.arrow", amount: 5 },
    ]);
  });

  it("does not partially award optional loot when capacity is insufficient", () => {
    const inventory = new Inventory(items, 2);
    const cave = new MiniCaveController(inventory);
    cave.advance();
    cave.advance();
    const before = inventory.snapshot();
    expect(cave.takeOptionalReward()).toMatchObject({
      ok: false,
      reason: "capacity",
    });
    expect(inventory.snapshot()).toEqual(before);
  });
});

describe("push-or-return decision", () => {
  it("summarizes health, nourishment, ammo, healing, risk, and current loot", () => {
    const { cave } = enterThreshold();
    expect(
      cave.riskSummary({
        health: 38,
        nourishment: 20,
        arrows: 2,
        bandages: 0,
      }),
    ).toMatchObject({
      risk: "extreme",
      bossName: "Spider Matriarch",
      warnings: [
        "HP ต่ำกว่า 50",
        "อาหารอยู่ระดับ Weak หรือต่ำกว่า",
        "Arrow เหลือน้อย",
        "ไม่มี Bandage",
      ],
    });
  });

  it("lets the player return while keeping all current loot", () => {
    const { cave, inventory } = enterThreshold();
    const result = cave.chooseReturn();
    expect(result).toMatchObject({
      ok: true,
      result: {
        outcome: "returned",
        roomCount: 5,
      },
    });
    expect(inventory.quantity("item.venom_gland")).toBe(1);
    expect(inventory.quantity("item.herb")).toBe(2);
    expect(inventory.quantity("item.arrow")).toBe(5);
  });

  it("lets the player push into the boss room and resolve the outcome", () => {
    const { cave } = enterThreshold();
    expect(cave.choosePush()).toMatchObject({
      ok: true,
      result: { outcome: "boss-ready" },
    });
    expect(cave.currentRoom.type).toBe("boss");
    expect(cave.resolveBoss(true)).toMatchObject({
      ok: true,
      result: { outcome: "victory" },
    });
  });
});

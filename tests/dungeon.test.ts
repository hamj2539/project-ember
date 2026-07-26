import { describe, expect, it } from "vitest";
import rawItems from "../src/game/data/items.json";
import {
  MINI_CAVE_ROOMS,
  MiniCaveController,
  caveVariantForSeed,
  relicForCaveVariant,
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
  it("claims a route reward once when entering", () => {
    const inventory = new Inventory(items);
    const cave = new MiniCaveController(
      inventory,
      "cave.spider_nest",
      [{ itemId: "item.arrow", amount: 3 }],
    );
    cave.advance();
    expect(inventory.quantity("item.arrow")).toBe(3);
    expect(cave.lootGained).toContainEqual({
      itemId: "item.arrow",
      amount: 3,
    });
  });
  it("selects repeatable cave variants with different bosses and loot", () => {
    const first = caveVariantForSeed("loop-one");
    expect(caveVariantForSeed("loop-one")).toBe(first);
    const inventory = new Inventory(items);
    const cave = new MiniCaveController(inventory, "cave.ashen_hollow");
    cave.advance();
    cave.advance();
    cave.takeOptionalReward();
    expect(cave.riskSummary({
      health: 100,
      nourishment: 100,
      arrows: 10,
      bandages: 2,
    })).toMatchObject({
      bossName: "Ash Wyrm",
      bossEnemyId: "enemy.ash_wyrm",
    });
    expect(inventory.quantity("item.bandage")).toBe(1);
    expect(inventory.quantity("item.stone")).toBe(3);
  });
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

describe("Drowned Vault", () => {
  it("uses Wetlands rooms and rewards", () => {
    const inventory = new Inventory(items);
    const cave = new MiniCaveController(inventory, "cave.drowned_vault");

    expect(cave.currentRoom.title).toBe("Drowned Vault");
    expect(cave.advance().ok).toBe(true);
    expect(cave.currentRoom.title).toBe("Leech Channel");
    expect(cave.advance().ok).toBe(true);
    expect(inventory.quantity("item.blackwater_moss")).toBe(2);
    expect(cave.takeOptionalReward().ok).toBe(true);
    expect(inventory.quantity("item.mire_antidote")).toBe(1);
    expect(inventory.quantity("item.bandage")).toBe(1);
    expect(
      cave.riskSummary({
        health: 100,
        nourishment: 100,
        arrows: 10,
        bandages: 2,
      }),
    ).toMatchObject({
      bossName: "Bog Colossus",
      bossEnemyId: "enemy.bog_colossus",
    });
  });
});

describe("Cave relic identity", () => {
  it("assigns a distinct relic to every Cave route", () => {
    expect(relicForCaveVariant("cave.spider_nest")).toBe(
      "relic.venomous_heart",
    );
    expect(relicForCaveVariant("cave.ashen_hollow")).toBe(
      "relic.ember_keeper",
    );
    expect(relicForCaveVariant("cave.drowned_vault")).toBe(
      "relic.ancient_compass",
    );
  });
});

describe("Cave narrative identity", () => {
  it("uses route-specific encounter, loot, and boss messages", () => {
    const inventory = new Inventory(items);
    const cave = new MiniCaveController(inventory, "cave.drowned_vault");
    expect(cave.encounterName).toBe("Leech Channel");
    expect(cave.advance()).toMatchObject({
      message: "เข้าสู่ Leech Channel",
    });
    expect(cave.advance()).toMatchObject({
      message: "ฝ่า Leech Channel • ได้ Blackwater Moss ×2",
    });
    expect(cave.takeOptionalReward()).toMatchObject({
      message:
        "กู้ Drowned Apothecary • ได้ Mire Antidote ×1 และ Bandage ×1",
    });
    expect(cave.choosePush()).toMatchObject({
      message: "เปิดทางสู่ Bog Colossus",
    });
    expect(cave.resolveBoss(true)).toMatchObject({
      message: "พิชิต Bog Colossus",
    });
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
        "Venom Cone • แนะนำ Mire Antidote",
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

  it("shows boss-specific preparation warnings", () => {
    const spider = enterThreshold().cave.riskSummary({
      health: 100,
      nourishment: 100,
      arrows: 10,
      bandages: 2,
      antidotes: 0,
    });
    expect(spider.countermeasure).toContain("Venom Cone");
    expect(spider.warnings).toContain(
      "Venom Cone • แนะนำ Mire Antidote",
    );

    const inventory = new Inventory(items);
    const ashen = new MiniCaveController(inventory, "cave.ashen_hollow");
    ashen.advance();
    ashen.advance();
    ashen.advance();
    const ashRisk = ashen.riskSummary({
      health: 100,
      nourishment: 100,
      arrows: 10,
      bandages: 1,
      antidotes: 0,
    });
    expect(ashRisk.countermeasure).toContain("Flame Cone");
    expect(ashRisk.warnings).toContain(
      "Flame Cone รุนแรง • แนะนำ Bandage ×2",
    );
  });
});

import { describe, expect, it } from "vitest";
import { CraftingController } from "../src/game/application/CraftingController";
import rawItems from "../src/game/data/items.json";
import rawRecipes from "../src/game/data/recipes.json";
import { GameClock } from "../src/game/domain/gameClock";
import { Inventory } from "../src/game/domain/inventory";
import { ItemRegistry } from "../src/game/domain/items";
import { RecipeRegistry } from "../src/game/domain/recipes";

const items = new ItemRegistry(rawItems);
const recipes = new RecipeRegistry(rawRecipes, items);

function setup(capacity = 18): {
  inventory: Inventory;
  clock: GameClock;
  crafting: CraftingController;
} {
  const inventory = new Inventory(items, capacity);
  const clock = new GameClock(480);
  return {
    inventory,
    clock,
    crafting: new CraftingController(recipes, inventory, clock),
  };
}

describe("recipe registry", () => {
  it("loads and validates all vertical-slice recipes from JSON", () => {
    expect(recipes.size).toBe(10);
    expect(recipes.all()).toHaveLength(10);
    expect(recipes.get("recipe.poison_coating").requiredNpcTags).toContain("alchemy");
    expect(recipes.get("recipe.sharpening_oil").outputs).toEqual([
      { itemId: "item.sharpening_oil", amount: 1 },
    ]);
    expect(recipes.get("recipe.mire_antidote").requiredNpcTags).toContain(
      "alchemy",
    );
    expect(() => recipes.get("recipe.unknown")).toThrow("Unknown recipe ID");
  });
});

describe("atomic crafting", () => {
  it("consumes, produces, advances time, and returns a domain event", () => {
    const { inventory, clock, crafting } = setup();
    inventory.add("item.wood", 1);
    inventory.add("item.stone", 1);
    const result = crafting.craft("recipe.arrow", {
      station: "field",
      npcTags: [],
    });
    expect(result).toMatchObject({
      ok: true,
      event: {
        type: "crafted",
        recipeId: "recipe.arrow",
        minutesAdvanced: 10,
      },
    });
    expect(inventory.quantity("item.wood")).toBe(0);
    expect(inventory.quantity("item.stone")).toBe(0);
    expect(inventory.quantity("item.arrow")).toBe(5);
    expect(clock.totalMinutes).toBe(490);
  });

  it("rejects missing materials without changing inventory or time", () => {
    const { inventory, clock, crafting } = setup();
    inventory.add("item.wood", 1);
    const before = inventory.snapshot();
    expect(
      crafting.craft("recipe.arrow", { station: "field", npcTags: [] }),
    ).toMatchObject({ ok: false, reason: "missing-material" });
    expect(inventory.snapshot()).toEqual(before);
    expect(clock.totalMinutes).toBe(480);
  });

  it("rejects the wrong station before consuming materials", () => {
    const { inventory, crafting } = setup();
    inventory.add("item.wood", 10);
    inventory.add("item.stone", 10);
    const before = inventory.snapshot();
    expect(
      crafting.craft("recipe.sword", { station: "field", npcTags: [] }),
    ).toMatchObject({ ok: false, reason: "wrong-station" });
    expect(inventory.snapshot()).toEqual(before);
  });

  it("enforces required NPC tags", () => {
    const { crafting } = setup();
    expect(
      crafting.craft("recipe.poison_coating", {
        station: "alchemy",
        npcTags: [],
      }),
    ).toMatchObject({ ok: false, reason: "missing-npc-tag" });
  });

  it("rolls back ingredients when outputs exceed capacity", () => {
    const { inventory, clock, crafting } = setup(2);
    inventory.add("item.wood", 3);
    inventory.add("item.fiber", 20);
    const before = inventory.snapshot();
    expect(
      crafting.craft("recipe.bow", {
        station: "workbench",
        npcTags: [],
      }),
    ).toMatchObject({ ok: false, reason: "capacity" });
    expect(inventory.snapshot()).toEqual(before);
    expect(clock.totalMinutes).toBe(480);
  });

  it("does not craft while the game clock is paused", () => {
    const { inventory, clock, crafting } = setup();
    inventory.add("item.wood", 1);
    inventory.add("item.stone", 1);
    const before = inventory.snapshot();
    clock.setPaused(true);
    expect(
      crafting.craft("recipe.arrow", { station: "field", npcTags: [] }),
    ).toMatchObject({ ok: false, reason: "paused" });
    expect(inventory.snapshot()).toEqual(before);
  });
});

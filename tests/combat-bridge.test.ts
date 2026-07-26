import { describe, expect, it } from "vitest";
import {
  calculateCombatConsumption,
  createTacticalLoadout,
} from "../src/game/domain/combatBridge";

describe("world-to-combat bridge", () => {
  it("uses a Bow only when both Bow and Arrow are available", () => {
    expect(
      createTacticalLoadout([
        { itemId: "item.bow", amount: 1 },
        { itemId: "item.arrow", amount: 4 },
        { itemId: "item.bandage", amount: 2 },
        { itemId: "item.poison_coating", amount: 1 },
      ], 63),
    ).toEqual({
      health: 63,
      weaponId: "item.bow",
      arrows: 4,
      bandages: 2,
      coatingCharges: 3,
      poisonCoatings: 1,
      sharpeningCharges: 0,
      sharpeningOils: 0,
      antidotes: 0,
    });
    expect(
      createTacticalLoadout([{ itemId: "item.bow", amount: 1 }]).weaponId,
    ).toBe("item.sword");
    expect(
      createTacticalLoadout(
        [
          { itemId: "item.sword", amount: 1 },
          { itemId: "item.bow", amount: 1 },
          { itemId: "item.arrow", amount: 4 },
        ],
        100,
        "item.sword",
      ).weaponId,
    ).toBe("item.sword");
  });

  it("prepares three Bleed charges when Sword has Sharpening Oil", () => {
    expect(
      createTacticalLoadout(
        [
          { itemId: "item.sword", amount: 1 },
          { itemId: "item.sharpening_oil", amount: 1 },
        ],
        100,
        "item.sword",
      ),
    ).toMatchObject({
      weaponId: "item.sword",
      sharpeningCharges: 3,
      sharpeningOils: 1,
      poisonCoatings: 0,
    });
  });

  it("returns only consumables actually spent in combat", () => {
    expect(
      calculateCombatConsumption(
        {
          arrows: 5,
          bandages: 2,
          poisonCoatings: 1,
          sharpeningOils: 0,
          antidotes: 2,
        },
        { arrows: 3, bandages: 1, antidotes: 1 },
      ),
    ).toEqual({
      arrows: 2,
      bandages: 1,
      poisonCoatings: 1,
      sharpeningOils: 0,
      antidotes: 1,
    });
  });
});

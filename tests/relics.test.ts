import { describe, expect, it } from "vitest";
import {
  campfireWoodCost,
  isRelicId,
  relicById,
} from "../src/game/domain/relics";

describe("relic rules", () => {
  it("reduces campfire wood cost for Ember Keeper without reaching zero", () => {
    expect(campfireWoodCost(3, ["relic.ember_keeper"])).toBe(2);
    expect(campfireWoodCost(1, ["relic.ember_keeper"])).toBe(1);
    expect(campfireWoodCost(3, [])).toBe(3);
  });

  it("validates and resolves locked relic IDs", () => {
    expect(isRelicId("relic.ancient_compass")).toBe(true);
    expect(isRelicId("relic.unknown")).toBe(false);
    expect(relicById("relic.venomous_heart").name).toBe("Venomous Heart");
  });
});

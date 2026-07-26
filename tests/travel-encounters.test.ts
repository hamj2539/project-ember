import { describe, expect, it } from "vitest";
import { travelEncounter } from "../src/game/domain/travelEncounters";

describe("travel encounters", () => {
  it("is deterministic for a route leg and seed", () => {
    const input = {
      runSeed: "travel-campaign",
      fromRegionIndex: 1,
      routeId: "direct" as const,
    };
    expect(travelEncounter(input)).toEqual(travelEncounter(input));
  });

  it("keeps rough ground out of the Safe Trail pool", () => {
    for (let index = 0; index < 50; index += 1) {
      expect(
        travelEncounter({
          runSeed: `safe-${index}`,
          fromRegionIndex: index % 2,
          routeId: "safe",
        }).id,
      ).not.toBe("rough-ground");
    }
  });

  it("varies Direct Route encounters across seeds", () => {
    const ids = new Set(
      Array.from({ length: 50 }, (_, index) =>
        travelEncounter({
          runSeed: `direct-${index}`,
          fromRegionIndex: index % 2,
          routeId: "direct",
        }).id,
      ),
    );
    expect(ids).toEqual(
      new Set(["forager-cache", "old-marker", "rough-ground"]),
    );
  });
});

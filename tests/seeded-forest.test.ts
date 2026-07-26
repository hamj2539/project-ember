import { describe, expect, it } from "vitest";
import {
  SeededForestGenerator,
  forestMapCode,
  isForestContentReachable,
  isForestWalkable,
} from "../src/game/domain/forest";
import { SeededRandom } from "../src/game/infrastructure/seededRandom";

function generate(seed: string) {
  return new SeededForestGenerator(new SeededRandom(seed)).generate(seed);
}

describe("seeded random source", () => {
  it("produces the same sequence from the same seed", () => {
    const first = new SeededRandom("repeatable");
    const second = new SeededRandom("repeatable");
    expect(Array.from({ length: 8 }, () => first.next())).toEqual(
      Array.from({ length: 8 }, () => second.next()),
    );
  });

  it("serializes and restores its cursor exactly", () => {
    const original = new SeededRandom("saveable");
    original.next();
    original.integer(2, 10);
    const saved = JSON.parse(JSON.stringify(original.snapshot)) as ReturnType<
      typeof randomStateShape
    >;
    const restored = new SeededRandom("saveable", saved);
    expect(restored.next()).toBe(original.next());
    expect(restored.snapshot.cursor).toBe(original.snapshot.cursor);
  });
});

describe("seeded forest generation", () => {
  it("gives repeatable seeds a short player-facing map code", () => {
    expect(forestMapCode("ember-campaign-a-loop-1")).toBe(
      forestMapCode("ember-campaign-a-loop-1"),
    );
    expect(forestMapCode("ember-campaign-a-loop-1")).not.toBe(
      forestMapCode("ember-campaign-a-loop-2"),
    );
    expect(forestMapCode("ember-campaign-a-loop-1")).toMatch(/^[0-9A-Z]{7}$/);
  });

  it("produces identical structure from the same seed", () => {
    expect(generate("forest-alpha")).toEqual(generate("forest-alpha"));
  });

  it("produces different structure from different seeds", () => {
    expect(generate("forest-alpha")).not.toEqual(generate("forest-beta"));
  });

  it("places all four required POIs without overlaps", () => {
    const forest = generate("poi-check");
    const regionalPoi =
      forest.biomeId === "biome.ashen_grove"
        ? "poi.ash_shrine"
        : forest.biomeId === "biome.ruined_wetlands"
          ? "poi.sunken_archive"
          : "poi.mira_event";
    expect(forest.pois.map((poi) => poi.id).sort()).toEqual(
      [
        "poi.abandoned_camp",
        "poi.echo_site",
        "poi.mini_cave",
        regionalPoi,
      ].sort(),
    );
    const occupied = forest.pois.map(
      (poi) => `${poi.coordinate.x},${poi.coordinate.y}`,
    );
    expect(new Set(occupied).size).toBe(4);
    expect(forest.pois.every((poi) => isForestWalkable(forest, poi.coordinate))).toBe(
      true,
    );
  });

  it("places repeatable resources only on distinct walkable tiles", () => {
    const forest = generate("resource-check");
    expect(forest.resources).toHaveLength(36);
    const occupied = forest.resources.map(
      (resource) => `${resource.coordinate.x},${resource.coordinate.y}`,
    );
    expect(new Set(occupied).size).toBe(forest.resources.length);
    expect(
      forest.resources.every((resource) =>
        isForestWalkable(forest, resource.coordinate),
      ),
    ).toBe(true);
    const rewardIds = new Set(
      forest.resources.map((resource) => resource.rewardId),
    );
    expect(rewardIds).toEqual(
      new Set([
        "item.wood",
        "item.stone",
        "item.berry",
        "item.fiber",
        forest.biomeId === "biome.ruined_wetlands"
          ? "item.blackwater_moss"
          : "item.herb",
      ]),
    );
  });

  it("places the enemy set belonging to the selected biome", () => {
    const forest = generate("threat-check");
    expect(forest.threats.map((threat) => threat.enemyId)).toEqual(
      forest.biomeId === "biome.ruined_wetlands"
        ? [
            "enemy.mire_stalker",
            "enemy.mire_stalker",
            "enemy.bog_leech",
            "enemy.bog_leech",
          ]
      : forest.biomeId === "biome.ashen_grove"
        ? [
            "enemy.boar",
            "enemy.boar",
            "enemy.ember_wraith",
            "enemy.ember_wraith",
          ]
        : ["enemy.wolf", "enemy.wolf", "enemy.spider", "enemy.spider"],
    );
    expect(
      new Set(
        forest.threats.map(
          (threat) => `${threat.coordinate.x},${threat.coordinate.y}`,
        ),
      ).size,
    ).toBe(4);
  });

  it("keeps every required destination reachable across many loop seeds", () => {
    for (let loop = 1; loop <= 100; loop += 1) {
      expect(isForestContentReachable(generate(`ember-loop-${loop}`))).toBe(true);
    }
  });
});

function randomStateShape(): {
  schemaVersion: 1;
  seed: string;
  state: number;
  cursor: number;
} {
  return { schemaVersion: 1, seed: "", state: 0, cursor: 0 };
}

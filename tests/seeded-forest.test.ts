import { describe, expect, it } from "vitest";
import {
  SeededForestGenerator,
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
  it("produces identical structure from the same seed", () => {
    expect(generate("forest-alpha")).toEqual(generate("forest-alpha"));
  });

  it("produces different structure from different seeds", () => {
    expect(generate("forest-alpha")).not.toEqual(generate("forest-beta"));
  });

  it("places all four required POIs without overlaps", () => {
    const forest = generate("poi-check");
    expect(forest.pois.map((poi) => poi.id).sort()).toEqual(
      [
        "poi.abandoned_camp",
        "poi.echo_site",
        "poi.mini_cave",
        "poi.mira_event",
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
        "item.herb",
      ]),
    );
  });

  it("places two Wolves and two Spiders as repeatable forest encounters", () => {
    const forest = generate("threat-check");
    expect(forest.threats.map((threat) => threat.enemyId)).toEqual([
      "enemy.wolf",
      "enemy.wolf",
      "enemy.spider",
      "enemy.spider",
    ]);
    expect(
      new Set(
        forest.threats.map(
          (threat) => `${threat.coordinate.x},${threat.coordinate.y}`,
        ),
      ).size,
    ).toBe(4);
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

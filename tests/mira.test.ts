import { describe, expect, it } from "vitest";
import rawItems from "../src/game/data/items.json";
import rawRecipes from "../src/game/data/recipes.json";
import { ItemRegistry } from "../src/game/domain/items";
import { MiraController } from "../src/game/domain/mira";
import { RecipeRegistry } from "../src/game/domain/recipes";

const recipes = new RecipeRegistry(rawRecipes, new ItemRegistry(rawItems));

describe("Mira rescue event", () => {
  it("recruits Mira, starts Trust at one, and unlocks alchemy capability", () => {
    const mira = new MiraController();
    expect(mira.beginEncounter()).toContain("ช่วยเธอหรือจากไป");
    expect(mira.chooseHelp()).toMatchObject({
      ok: true,
      status: "recruited",
      unlockedTags: ["alchemy"],
    });
    expect(mira.snapshot).toEqual({
      schemaVersion: 1,
      status: "recruited",
      trust: 1,
      capabilityTags: ["alchemy"],
    });
  });

  it("supports a permanent leave choice without granting capabilities", () => {
    const mira = new MiraController();
    mira.beginEncounter();
    expect(mira.chooseLeave()).toMatchObject({
      ok: true,
      status: "declined",
      unlockedTags: [],
    });
    expect(mira.chooseHelp()).toMatchObject({
      ok: false,
      reason: "choice-unavailable",
    });
  });

  it("clamps Trust to the documented zero-through-three range", () => {
    const mira = new MiraController();
    mira.beginEncounter();
    mira.chooseHelp();
    expect(mira.changeTrust(10)).toBe(3);
    expect(mira.changeTrust(-10)).toBe(0);
  });
});

describe("Mira persistence and recipe capability", () => {
  it("restores a saved decision into an existing controller", () => {
    const mira = new MiraController();
    mira.restore({
      schemaVersion: 1,
      status: "declined",
      trust: 0,
      capabilityTags: [],
    });
    expect(mira.snapshot.status).toBe("declined");
    expect(mira.chooseHelp()).toMatchObject({ ok: false });
  });

  it("round-trips the recruited event outcome as plain JSON", () => {
    const mira = new MiraController();
    mira.beginEncounter();
    mira.chooseHelp();
    const saved = JSON.parse(JSON.stringify(mira.snapshot)) as ReturnType<
      typeof miraStateShape
    >;
    const restored = new MiraController(saved);
    expect(restored.snapshot).toEqual(mira.snapshot);
    expect(restored.beginEncounter()).toContain("เข้าร่วมแคมป์แล้ว");
  });

  it("changes which recipes are available", () => {
    const mira = new MiraController();
    const before = recipes.availableForNpcTags(mira.snapshot.capabilityTags);
    expect(before.some((recipe) => recipe.id === "recipe.poison_coating")).toBe(false);

    mira.beginEncounter();
    mira.chooseHelp();
    const after = recipes.availableForNpcTags(mira.snapshot.capabilityTags);
    expect(after.some((recipe) => recipe.id === "recipe.poison_coating")).toBe(true);
    expect(after.some((recipe) => recipe.id === "recipe.alchemy_station")).toBe(true);
  });
});

function miraStateShape(): {
  schemaVersion: 1;
  status: "unencountered" | "awaiting-choice" | "recruited" | "declined";
  trust: 0 | 1 | 2 | 3;
  capabilityTags: string[];
} {
  return {
    schemaVersion: 1,
    status: "unencountered",
    trust: 0,
    capabilityTags: [],
  };
}

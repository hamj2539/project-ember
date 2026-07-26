import { describe, expect, it } from "vitest";
import {
  COMBAT_COLUMNS,
  COMBAT_ROWS,
  COMBAT_TILE_SIZE,
  TacticalCombat,
  hasLineOfSight,
} from "../src/game/domain/tacticalCombat";

describe("7 by 8 tactical combat grid", () => {
  it("uses practical portrait touch cells", () => {
    expect(COMBAT_COLUMNS).toBe(7);
    expect(COMBAT_ROWS).toBe(8);
    expect(COMBAT_TILE_SIZE).toBeGreaterThanOrEqual(67);
  });

  it("moves orthogonally and spends one AP without going negative", () => {
    const combat = new TacticalCombat();
    expect(combat.move({ x: 3, y: 5 })).toMatchObject({ ok: true });
    expect(combat.snapshot.player.ap).toBe(1);
    expect(combat.move({ x: 3, y: 4 })).toMatchObject({ ok: true });
    expect(combat.snapshot.player.ap).toBe(0);
    expect(combat.move({ x: 3, y: 3 })).toMatchObject({
      ok: false,
      reason: "no-ap",
    });
    expect(combat.snapshot.player.ap).toBe(0);
  });
});

describe("player and enemy phases", () => {
  it("turns Sharpening Oil into a distinct Sword Bleed build", () => {
    const combat = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 2 },
        weaponId: "item.sword",
        sharpeningCharges: 3,
      },
      enemy: {
        id: "enemy.wolf",
        coordinate: { x: 3, y: 1 },
        health: 30,
        maxHealth: 30,
      },
      blocked: [],
    });

    expect(combat.attack()).toMatchObject({ ok: true });
    expect(combat.snapshot.player.sharpeningCharges).toBe(2);
    expect(combat.snapshot.enemy).toMatchObject({
      health: 22,
      bleedStacks: 1,
    });
    combat.endTurn();
    expect(combat.snapshot.enemy).toMatchObject({
      health: 19,
      bleedStacks: 0,
    });
  });

  it("lets Sword Guard reduce a melee hit and counterattack", () => {
    const combat = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 4 },
        weaponId: "item.sword",
        health: 50,
      },
      enemy: {
        id: "enemy.wolf",
        coordinate: { x: 3, y: 3 },
        health: 20,
        maxHealth: 20,
      },
      blocked: [],
    });
    expect(combat.guard()).toMatchObject({ ok: true });
    expect(combat.endTurn()).toMatchObject({ ok: true });
    expect(combat.snapshot.player.health).toBe(46);
    expect(combat.snapshot.enemy.health).toBe(16);
    expect(combat.snapshot.player.guarding).toBe(false);
  });

  it("rejects Guard while using Bow", () => {
    const combat = new TacticalCombat({
      player: { weaponId: "item.bow" },
    });
    expect(combat.guard()).toMatchObject({
      ok: false,
      reason: "wrong-weapon",
    });
  });

  it("applies Venomous Heart poison and healing tradeoff when enabled", () => {
    const combat = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 4 },
        health: 50,
        ap: 10,
        weaponId: "item.bow",
        arrows: 5,
        bandages: 1,
        coatingCharges: 5,
      },
      enemy: {
        coordinate: { x: 3, y: 2 },
        health: 100,
        maxHealth: 100,
      },
      blocked: [],
      maxEnemyPoisonStacks: 5,
      healingReceivedMultiplier: 0.75,
    });

    expect(combat.useBandage().ok).toBe(true);
    expect(combat.snapshot.player.health).toBe(65);
    for (let shot = 0; shot < 5; shot += 1) {
      expect(combat.attack().ok).toBe(true);
    }
    expect(combat.snapshot.enemy.poisonStacks).toBe(5);
  });

  it("applies coating on Bow hits and resolves enemy poison at turn end", () => {
    const combat = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 4 },
        weaponId: "item.bow",
        arrows: 2,
        coatingCharges: 3,
      },
      enemy: {
        id: "enemy.spider",
        coordinate: { x: 3, y: 1 },
        health: 20,
        maxHealth: 20,
      },
      blocked: [],
    });
    expect(combat.attack()).toMatchObject({ ok: true });
    expect(combat.snapshot.enemy).toMatchObject({
      health: 12,
      poisonStacks: 1,
    });
    expect(combat.snapshot.player.coatingCharges).toBe(2);
    combat.endTurn();
    expect(combat.snapshot.enemy).toMatchObject({
      health: 10,
      poisonStacks: 0,
    });
  });

  it("runs a deterministic enemy phase and restores two player AP", () => {
    const first = new TacticalCombat();
    const second = new TacticalCombat();
    expect(first.endTurn()).toEqual(second.endTurn());
    expect(first.snapshot).toEqual(second.snapshot);
    expect(first.snapshot.phase).toBe("player");
    expect(first.snapshot.player.ap).toBe(2);
    expect(first.snapshot.round).toBe(2);
  });

  it("supports attack, item, and end-turn actions", () => {
    const combat = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 2 },
        health: 70,
        maxHealth: 100,
        ap: 2,
        weaponId: "item.sword",
        arrows: 0,
        bandages: 1,
      },
    });
    expect(combat.attack()).toMatchObject({ ok: true });
    expect(combat.useBandage()).toMatchObject({ ok: true });
    expect(combat.snapshot.player.health).toBe(90);
    expect(combat.snapshot.player.ap).toBe(0);
    expect(combat.endTurn()).toMatchObject({ ok: true });
  });
});

describe("Bow line of sight", () => {
  it("detects clear and blocked lines deterministically", () => {
    expect(hasLineOfSight({ x: 0, y: 0 }, { x: 4, y: 0 }, [])).toBe(true);
    expect(
      hasLineOfSight({ x: 0, y: 0 }, { x: 4, y: 0 }, [{ x: 2, y: 0 }]),
    ).toBe(false);
  });

  it("requires range, line of sight, and Arrow before spending AP", () => {
    const blocked = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 6 },
        health: 100,
        maxHealth: 100,
        ap: 2,
        weaponId: "item.bow",
        arrows: 1,
        bandages: 0,
      },
      enemy: {
        id: "enemy.wolf",
        coordinate: { x: 3, y: 2 },
        health: 30,
        maxHealth: 30,
      },
      blocked: [{ x: 3, y: 4 }],
    });
    expect(blocked.attack()).toMatchObject({
      ok: false,
      reason: "blocked-line-of-sight",
    });
    expect(blocked.snapshot.player.ap).toBe(2);
    expect(blocked.snapshot.player.arrows).toBe(1);

    const clear = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 6 },
        health: 100,
        maxHealth: 100,
        ap: 2,
        weaponId: "item.bow",
        arrows: 1,
        bandages: 0,
      },
      enemy: {
        id: "enemy.wolf",
        coordinate: { x: 3, y: 2 },
        health: 30,
        maxHealth: 30,
      },
      blocked: [],
    });
    expect(clear.attack()).toMatchObject({ ok: true });
    expect(clear.snapshot.player.ap).toBe(1);
    expect(clear.snapshot.player.arrows).toBe(0);
  });
});

describe("combat result", () => {
  it("uses Mire Antidote to clear all player poison and heal", () => {
    const combat = new TacticalCombat({
      player: {
        health: 70,
        poisonStacks: 3,
        antidotes: 1,
      },
    });
    expect(combat.useAntidote()).toMatchObject({ ok: true });
    expect(combat.snapshot.player).toMatchObject({
      health: 75,
      poisonStacks: 0,
      antidotes: 0,
      ap: 1,
    });
  });

  it("returns victory data to the run when the enemy reaches zero HP", () => {
    const combat = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 2 },
        health: 80,
        maxHealth: 100,
        ap: 2,
        weaponId: "item.sword",
        arrows: 0,
        bandages: 0,
      },
      enemy: {
        id: "enemy.wolf",
        coordinate: { x: 3, y: 1 },
        health: 10,
        maxHealth: 30,
      },
    });
    expect(combat.attack()).toMatchObject({
      ok: true,
      result: { outcome: "victory", remainingHealth: 80, rounds: 1 },
    });
    expect(combat.snapshot.phase).toBe("resolved");
    expect(combat.combatResult).toEqual({
      outcome: "victory",
      remainingHealth: 80,
      rounds: 1,
    });
  });
});

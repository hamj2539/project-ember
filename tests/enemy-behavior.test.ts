import { describe, expect, it } from "vitest";
import { TacticalCombat } from "../src/game/domain/tacticalCombat";

describe("Wolf behavior", () => {
  it("closes distance deterministically when not adjacent", () => {
    const first = new TacticalCombat();
    const second = new TacticalCombat();
    const beforeDistance = 5;
    first.endTurn();
    second.endTurn();
    const enemy = first.snapshot.enemy.coordinate;
    const player = first.snapshot.player.coordinate;
    const afterDistance = Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y);
    expect(afterDistance).toBeLessThan(beforeDistance);
    expect(first.snapshot.enemy.coordinate).toEqual(second.snapshot.enemy.coordinate);
  });
});

describe("Spider behavior", () => {
  it("applies poison when its bite hits", () => {
    const combat = new TacticalCombat({
      player: { coordinate: { x: 3, y: 2 } },
      enemy: {
        id: "enemy.spider",
        coordinate: { x: 3, y: 1 },
        health: 24,
        maxHealth: 24,
      },
    });
    combat.endTurn();
    expect(combat.snapshot.player.health).toBe(95);
    expect(combat.snapshot.player.poisonStacks).toBe(1);
    combat.endTurn();
    expect(combat.snapshot.player.health).toBe(88);
    expect(combat.snapshot.player.poisonStacks).toBe(1);
  });
});

describe("Ashen Grove enemies", () => {
  it("gives the Boar a heavier adjacent charge", () => {
    const combat = new TacticalCombat({
      player: { coordinate: { x: 3, y: 2 } },
      enemy: {
        id: "enemy.boar",
        coordinate: { x: 3, y: 1 },
        health: 42,
        maxHealth: 42,
      },
    });
    combat.endTurn();
    expect(combat.snapshot.player.health).toBe(89);
  });

  it("makes the Ash Wyrm a stronger solo telegraph boss", () => {
    const combat = new TacticalCombat({
      player: { coordinate: { x: 3, y: 3 }, health: 45 },
      enemy: {
        id: "enemy.ash_wyrm",
        coordinate: { x: 3, y: 1 },
        health: 92,
        maxHealth: 92,
      },
      blocked: [],
    });
    combat.endTurn();
    expect(combat.snapshot.summons).toHaveLength(0);
    expect(combat.snapshot.telegraph).toMatchObject({
      actionId: "flame-cone",
    });
    expect(combat.endTurn()).toMatchObject({
      result: {
        outcome: "defeat",
        causeOfDefeatId: "cause.ash_wyrm_flame_cone",
      },
    });
  });
});

describe("Ruined Wetlands enemies", () => {
  it("makes a survived Miasma Slam apply poison that Antidote clears", () => {
    const combat = new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 3 },
        health: 100,
        antidotes: 1,
      },
      enemy: {
        id: "enemy.bog_colossus",
        coordinate: { x: 3, y: 1 },
        health: 88,
        maxHealth: 88,
      },
      blocked: [],
    });
    combat.endTurn();
    combat.endTurn();
    expect(combat.snapshot.player).toMatchObject({
      health: 56,
      poisonStacks: 2,
      antidotes: 1,
    });
    expect(combat.useAntidote()).toMatchObject({ ok: true });
    expect(combat.snapshot.player).toMatchObject({
      health: 61,
      poisonStacks: 0,
      antidotes: 0,
    });
  });

  it("makes Bog Colossus telegraph a lethal Miasma Slam without summons", () => {
    const combat = new TacticalCombat({
      player: { coordinate: { x: 3, y: 3 }, health: 43 },
      enemy: {
        id: "enemy.bog_colossus",
        coordinate: { x: 3, y: 1 },
        health: 88,
        maxHealth: 88,
      },
      blocked: [],
    });
    combat.endTurn();
    expect(combat.snapshot.summons).toHaveLength(0);
    expect(combat.snapshot.telegraph).toMatchObject({
      actionId: "miasma-slam",
    });
    expect(combat.endTurn()).toMatchObject({
      result: {
        outcome: "defeat",
        causeOfDefeatId: "cause.bog_colossus_miasma_slam",
      },
    });
  });

  it("makes the Mire Stalker hit harder than a Wolf", () => {
    const combat = new TacticalCombat({
      player: { coordinate: { x: 3, y: 2 } },
      enemy: {
        id: "enemy.mire_stalker",
        coordinate: { x: 3, y: 1 },
        health: 46,
        maxHealth: 46,
      },
    });
    combat.endTurn();
    expect(combat.snapshot.player.health).toBe(91);
  });

  it("makes the Bog Leech apply poison", () => {
    const combat = new TacticalCombat({
      player: { coordinate: { x: 3, y: 2 } },
      enemy: {
        id: "enemy.bog_leech",
        coordinate: { x: 3, y: 1 },
        health: 38,
        maxHealth: 38,
      },
    });
    combat.endTurn();
    expect(combat.snapshot.player.poisonStacks).toBe(1);
  });
});

describe("Spider Matriarch behavior", () => {
  function createBossCombat(): TacticalCombat {
    return new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 3 },
        health: 35,
        maxHealth: 100,
      },
      enemy: {
        id: "enemy.spider_matriarch",
        coordinate: { x: 3, y: 1 },
        health: 80,
        maxHealth: 80,
      },
      blocked: [],
    });
  }

  it("summons and visibly telegraphs its cone one full turn before damage", () => {
    const combat = createBossCombat();
    const result = combat.endTurn();
    const state = combat.snapshot;
    expect(result).toMatchObject({ ok: true });
    expect(state.player.health).toBe(35);
    expect(state.summons).toHaveLength(1);
    expect(state.telegraph).toMatchObject({
      actionId: "venom-cone",
      createdRound: 1,
    });
    expect(
      state.telegraph?.tiles.some(
        (tile) =>
          tile.x === state.player.coordinate.x &&
          tile.y === state.player.coordinate.y,
      ),
    ).toBe(true);
  });

  it("resolves the telegraph next turn and records an explainable defeat cause", () => {
    const combat = createBossCombat();
    combat.endTurn();
    const result = combat.endTurn();
    expect(result).toMatchObject({
      ok: true,
      result: {
        outcome: "defeat",
        causeOfDefeatId: "cause.spider_matriarch_venom_cone",
      },
    });
    expect(combat.combatResult?.causeOfDefeatId).toBe(
      "cause.spider_matriarch_venom_cone",
    );
  });

  it("produces identical summons and telegraphs from identical state", () => {
    const first = createBossCombat();
    const second = createBossCombat();
    first.endTurn();
    second.endTurn();
    expect(first.snapshot).toEqual(second.snapshot);
  });

  it("applies poison when Venom Cone hits a survivor", () => {
    const combat = new TacticalCombat({
      player: { coordinate: { x: 3, y: 3 }, health: 100 },
      enemy: {
        id: "enemy.spider_matriarch",
        coordinate: { x: 3, y: 1 },
        health: 80,
        maxHealth: 80,
      },
      blocked: [],
    });
    combat.endTurn();
    combat.endTurn();
    expect(combat.snapshot.player.poisonStacks).toBe(2);
  });
});

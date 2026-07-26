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
});

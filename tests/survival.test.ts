import { describe, expect, it } from "vitest";
import { GameClock } from "../src/game/domain/gameClock";
import {
  SurvivalController,
  nourishmentStage,
  projectedCriticalDamage,
} from "../src/game/domain/survival";

describe("nourishment thresholds", () => {
  it.each([
    [50, "nourished"],
    [49.99, "hungry"],
    [25, "hungry"],
    [24.99, "weak"],
    [10, "weak"],
    [9.99, "starving"],
    [0, "critical"],
  ] as const)("maps %s nourishment to %s", (value, expected) => {
    expect(nourishmentStage(value)).toBe(expected);
  });
});

describe("direct survival damage", () => {
  it("applies bounded biome hazard damage", () => {
    const survival = new SurvivalController(new GameClock(), {
      health: 3,
    });
    expect(survival.applyDamage(5)).toBe(3);
    expect(survival.snapshot.health).toBe(0);
  });
});

describe("survival damage projection", () => {
  it("projects accumulated Critical damage without mutating state", () => {
    const state = {
      health: 5,
      nourishment: 0,
      criticalMinutes: 5,
    };
    expect(projectedCriticalDamage(state, 15, "regional-event")).toBe(4);
    expect(state).toEqual({
      health: 5,
      nourishment: 0,
      criticalMinutes: 5,
    });
  });

  it("uses the higher travel nourishment drain in projections", () => {
    const state = {
      health: 100,
      nourishment: 1,
      criticalMinutes: 0,
    };
    expect(projectedCriticalDamage(state, 34, "travel")).toBe(2);
    expect(projectedCriticalDamage(state, 34, "regional-event")).toBe(0);
  });
});

describe("action-driven survival", () => {
  it("restores food and health without exceeding their caps", () => {
    const survival = new SurvivalController(new GameClock(), {
      health: 90,
      nourishment: 92,
    });
    expect(survival.restoreNourishment(15)).toBe(8);
    expect(survival.restoreHealth(20)).toBe(10);
    expect(survival.snapshot).toMatchObject({
      health: 100,
      nourishment: 100,
    });
    expect(survival.restoreNourishment(15)).toBe(0);
    expect(survival.restoreHealth(20)).toBe(0);
  });

  it("applies survival drain during a two-hour camp rest before healing", () => {
    const clock = new GameClock(480);
    const survival = new SurvivalController(clock, {
      health: 50,
      nourishment: 80,
    });
    clock.advance(120, "rest");
    expect(survival.snapshot.nourishment).toBe(76);
    expect(survival.restoreHealth(30)).toBe(30);
    expect(survival.snapshot.health).toBe(80);
    expect(clock.totalMinutes).toBe(600);
  });

  it("restores health and nourishment without advancing time", () => {
    const survival = new SurvivalController(new GameClock());
    survival.restore({ health: 42, nourishment: 17, criticalMinutes: 4 });
    expect(survival.snapshot).toEqual({
      health: 42,
      nourishment: 17,
      criticalMinutes: 4,
    });
  });

  it("consumes nourishment from movement game minutes", () => {
    const clock = new GameClock();
    const survival = new SurvivalController(clock);
    clock.advance(30, "movement");
    expect(survival.snapshot.nourishment).toBeCloseTo(99);
  });

  it("uses the gather activity multiplier", () => {
    const clock = new GameClock();
    const survival = new SurvivalController(clock);
    clock.advance(10, "gather");
    expect(survival.snapshot.nourishment).toBeCloseTo(99.5);
  });

  it("does not lose HP before Critical", () => {
    const clock = new GameClock();
    const survival = new SurvivalController(clock, { nourishment: 1, health: 100 });
    clock.advance(20, "movement");
    expect(survival.snapshot.health).toBe(100);
    expect(survival.snapshot.nourishment).toBeGreaterThan(0);
  });

  it("drains two HP per ten full minutes at Critical", () => {
    const clock = new GameClock();
    const survival = new SurvivalController(clock, { nourishment: 0, health: 100 });
    clock.advance(9, "movement");
    expect(survival.snapshot.health).toBe(100);
    clock.advance(1, "movement");
    expect(survival.snapshot.health).toBe(98);
  });

  it("only counts the critical portion of an event for damage", () => {
    const clock = new GameClock();
    const survival = new SurvivalController(clock, { nourishment: 0.1, health: 100 });
    clock.advance(12, "movement");
    expect(survival.snapshot.nourishment).toBe(0);
    expect(survival.snapshot.health).toBe(100);
    clock.advance(1, "movement");
    expect(survival.snapshot.health).toBe(98);
  });

  it("does not consume nourishment while paused or after restoring state", () => {
    const clock = new GameClock();
    const survival = new SurvivalController(clock, { nourishment: 42 });
    clock.setPaused(true);
    clock.advance(30, "movement");
    expect(survival.snapshot.nourishment).toBe(42);

    const restoredClock = new GameClock(clock.totalMinutes);
    const restored = new SurvivalController(restoredClock, survival.snapshot);
    expect(restored.snapshot).toEqual(survival.snapshot);
  });
});

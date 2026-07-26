import { describe, expect, it, vi } from "vitest";
import { GameClock, formatCalendarTime } from "../src/game/domain/gameClock";

describe("action-based game clock", () => {
  it("derives day and clock time across midnight", () => {
    const clock = new GameClock(1_438);
    clock.advance(2, "movement");
    expect(clock.calendar).toEqual({ day: 2, hour: 0, minute: 0 });
    expect(formatCalendarTime(clock.calendar)).toBe("DAY 2 • 00:00");
  });

  it("emits a deterministic time-advanced event", () => {
    const listener = vi.fn();
    const clock = new GameClock(480);
    clock.subscribe(listener);
    clock.advance(10, "gather");
    expect(listener).toHaveBeenCalledWith({
      type: "time-advanced",
      previousMinutes: 480,
      currentMinutes: 490,
      deltaMinutes: 10,
      reason: "gather",
    });
  });

  it("does not advance while paused or from real elapsed time", () => {
    const clock = new GameClock(480);
    clock.setPaused(true);
    expect(clock.advance(2, "movement")).toBeNull();
    expect(clock.totalMinutes).toBe(480);
    clock.setPaused(false);
    expect(clock.totalMinutes).toBe(480);
  });

  it("rejects invalid time mutations", () => {
    const clock = new GameClock();
    expect(() => clock.advance(0, "movement")).toThrow();
    expect(() => clock.advance(1.5, "movement")).toThrow();
  });

  it("restores saved game time without emitting an action event", () => {
    const listener = vi.fn();
    const clock = new GameClock(480);
    clock.subscribe(listener);
    clock.restore(915);
    expect(clock.totalMinutes).toBe(915);
    expect(clock.calendar).toEqual({ day: 1, hour: 15, minute: 15 });
    expect(listener).not.toHaveBeenCalled();
  });
});

import { describe, expect, it } from "vitest";
import { WorldController } from "../src/game/application/WorldController";

describe("WorldController movement commands", () => {
  it("restores a saved walkable position and clears an old movement plan", () => {
    const controller = new WorldController(
      { x: 1, y: 1 },
      ({ x, y }) => x !== 3 || y !== 3,
      { columns: 5, rows: 5 },
    );
    controller.dispatch({ type: "move-to", target: { x: 4, y: 4 } });
    controller.restorePosition({ x: 2, y: 2 });
    expect(controller.playerPosition).toEqual({ x: 2, y: 2 });
    expect(controller.advanceMovement().status).toBe("arrived");
    expect(() => controller.restorePosition({ x: 3, y: 3 })).toThrow(
      "walkable grid tile",
    );
  });

  it("recalculates when the next step becomes blocked", () => {
    const blocked = new Set<string>();
    const controller = new WorldController(
      { x: 1, y: 1 },
      ({ x, y }) => !blocked.has(`${x},${y}`),
      { columns: 5, rows: 5 },
    );
    expect(controller.dispatch({ type: "move-to", target: { x: 3, y: 1 } }).status).toBe(
      "moving",
    );
    blocked.add("2,1");

    let result = controller.advanceMovement();
    while (result.status === "step") {
      result = controller.advanceMovement();
    }
    expect(result.status).toBe("arrived");
    expect(controller.playerPosition).toEqual({ x: 3, y: 1 });
  });

  it("stops with feedback when a changed map has no route", () => {
    const blocked = new Set<string>();
    const controller = new WorldController(
      { x: 0, y: 0 },
      ({ x, y }) => !blocked.has(`${x},${y}`),
      { columns: 3, rows: 3 },
    );
    controller.dispatch({ type: "move-to", target: { x: 2, y: 2 } });
    blocked.add("1,0");
    blocked.add("0,1");
    const result = controller.advanceMovement();
    expect(result.status).toBe("blocked");
    expect(result.message).toBeTruthy();
    expect(controller.playerPosition).toEqual({ x: 0, y: 0 });
  });
});

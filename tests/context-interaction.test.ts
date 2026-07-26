import { describe, expect, it } from "vitest";
import { ContextInteractionController } from "../src/game/application/ContextInteractionController";
import type { ResourceNode } from "../src/game/domain/resources";
import rawItems from "../src/game/data/items.json";
import { Inventory } from "../src/game/domain/inventory";
import { ItemRegistry } from "../src/game/domain/items";

const tree: ResourceNode = {
  id: "tree-test",
  kind: "tree",
  coordinate: { x: 2, y: 2 },
  rewardId: "item.wood",
  rewardAmount: 2,
  gathered: false,
};

describe("context interaction", () => {
  const createController = (capacity = 18): ContextInteractionController =>
    new ContextInteractionController(
      [tree],
      new Inventory(new ItemRegistry(rawItems), capacity),
    );

  it("restores gathered resources and request guards for a new run", () => {
    const controller = createController();
    controller.selectAt({ x: 2, y: 2 }, { x: 2, y: 1 });
    expect(
      controller.gatherSelected({ x: 2, y: 1 }, "same-request").status,
    ).toBe("gathered");
    expect(controller.gatheredResourceIds).toEqual(["tree-test"]);
    expect(controller.getResourceAt({ x: 2, y: 2 })).toBeUndefined();
    controller.reset();
    expect(controller.getResourceAt({ x: 2, y: 2 })).toBeDefined();
    controller.restoreGathered(["tree-test"]);
    expect(controller.getResourceAt({ x: 2, y: 2 })).toBeUndefined();
    controller.restoreGathered([]);
    controller.selectAt({ x: 2, y: 2 }, { x: 2, y: 1 });
    expect(
      controller.gatherSelected({ x: 2, y: 1 }, "same-request").status,
    ).toBe("gathered");
  });

  it("explains why gather is unavailable outside Manhattan range one", () => {
    const controller = createController();
    const view = controller.selectAt({ x: 2, y: 2 }, { x: 0, y: 0 });
    expect(view?.actionAvailable).toBe(false);
    expect(controller.gatherSelected({ x: 0, y: 0 }, "far").message).toContain("ข้างเคียง");
  });

  it("gathers atomically and advances ten game minutes", () => {
    const controller = createController();
    controller.selectAt({ x: 2, y: 2 }, { x: 2, y: 1 });
    const result = controller.gatherSelected({ x: 2, y: 1 }, "gather-1");
    expect(result).toMatchObject({
      status: "gathered",
      rewardId: "item.wood",
      rewardAmount: 2,
      minutesAdvanced: 10,
    });
    expect(controller.gameMinutes).toBe(10);
    expect(controller.getResourceAt({ x: 2, y: 2 })).toBeUndefined();
  });

  it("does not duplicate a reward when the same request fires twice", () => {
    const controller = createController();
    controller.selectAt({ x: 2, y: 2 }, { x: 2, y: 1 });
    expect(controller.gatherSelected({ x: 2, y: 1 }, "double-tap").status).toBe("gathered");
    expect(controller.gatherSelected({ x: 2, y: 1 }, "double-tap")).toMatchObject({
      status: "duplicate",
      minutesAdvanced: 0,
    });
    expect(controller.gameMinutes).toBe(10);
  });
});

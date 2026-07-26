import { GATHER_MINUTES } from "../constants";
import type { GridCoordinate } from "../domain/grid";
import {
  isSameCoordinate,
  manhattanDistance,
  type ResourceNode,
} from "../domain/resources";
import type { Inventory } from "../domain/inventory";
import { GameClock } from "../domain/gameClock";

export interface ContextView {
  selectedId: string | null;
  title: string;
  detail: string;
  actionLabel: string | null;
  actionAvailable: boolean;
}

export interface GatherResult {
  status: "gathered" | "unavailable" | "duplicate";
  message: string;
  resourceId?: string;
  rewardId?: string;
  rewardAmount?: number;
  minutesAdvanced: number;
}

export class ContextInteractionController {
  private readonly resources: ResourceNode[];
  private selectedId: string | null = null;
  private readonly handledRequestIds = new Set<string>();

  constructor(
    resources: readonly ResourceNode[],
    private readonly inventory: Inventory,
    private readonly clock: GameClock = new GameClock(),
  ) {
    this.resources = resources.map((resource) => ({
      ...resource,
      coordinate: { ...resource.coordinate },
    }));
  }

  get gameMinutes(): number {
    return this.clock.totalMinutes;
  }

  reset(): void {
    for (const resource of this.resources) {
      resource.gathered = false;
    }
    this.selectedId = null;
    this.handledRequestIds.clear();
  }

  get gatheredResourceIds(): readonly string[] {
    return this.resources
      .filter((resource) => resource.gathered)
      .map((resource) => resource.id);
  }

  restoreGathered(resourceIds: readonly string[]): void {
    const gathered = new Set(resourceIds);
    for (const resource of this.resources) {
      resource.gathered = gathered.has(resource.id);
    }
    this.selectedId = null;
    this.handledRequestIds.clear();
  }

  getResourceAt(coordinate: GridCoordinate): Readonly<ResourceNode> | undefined {
    return this.resources.find(
      (resource) => !resource.gathered && isSameCoordinate(resource.coordinate, coordinate),
    );
  }

  isOccupied(coordinate: GridCoordinate): boolean {
    return this.getResourceAt(coordinate) !== undefined;
  }

  selectAt(coordinate: GridCoordinate, playerPosition: GridCoordinate): ContextView | null {
    const resource = this.getResourceAt(coordinate);
    if (resource === undefined) {
      this.selectedId = null;
      return null;
    }
    this.selectedId = resource.id;
    return this.buildView(resource, playerPosition);
  }

  cancelSelection(): ContextView {
    this.selectedId = null;
    return this.emptyView();
  }

  getView(playerPosition: GridCoordinate): ContextView {
    const resource = this.selectedResource();
    return resource === undefined
      ? this.emptyView()
      : this.buildView(resource, playerPosition);
  }

  gatherSelected(playerPosition: GridCoordinate, requestId: string): GatherResult {
    if (this.handledRequestIds.has(requestId)) {
      return {
        status: "duplicate",
        message: "คำสั่งนี้ถูกดำเนินการแล้ว",
        minutesAdvanced: 0,
      };
    }
    this.handledRequestIds.add(requestId);

    const resource = this.selectedResource();
    if (resource === undefined || resource.gathered) {
      return {
        status: "unavailable",
        message: "ไม่มีทรัพยากรให้เก็บ",
        minutesAdvanced: 0,
      };
    }
    if (manhattanDistance(playerPosition, resource.coordinate) !== 1) {
      return {
        status: "unavailable",
        message: "ต้องยืนอยู่ช่องข้างเคียงก่อน",
        minutesAdvanced: 0,
      };
    }

    const inventoryResult = this.inventory.add(resource.rewardId, resource.rewardAmount);
    if (!inventoryResult.ok) {
      return {
        status: "unavailable",
        message:
          inventoryResult.reason === "capacity"
            ? "กระเป๋าเต็ม • ต้องจัดพื้นที่ก่อน"
            : "ไม่สามารถรับทรัพยากรได้",
        minutesAdvanced: 0,
      };
    }
    resource.gathered = true;
    const timeEvent = this.clock.advance(GATHER_MINUTES, "gather");
    if (timeEvent === null) {
      this.inventory.remove(resource.rewardId, resource.rewardAmount);
      return {
        status: "unavailable",
        message: "เกมกำลังหยุดชั่วคราว",
        minutesAdvanced: 0,
      };
    }
    this.selectedId = null;
    return {
      status: "gathered",
      message: `ได้รับ ${resource.rewardId.replace("item.", "")} ×${resource.rewardAmount} • ใช้เวลา ${GATHER_MINUTES} นาที`,
      resourceId: resource.id,
      rewardId: resource.rewardId,
      rewardAmount: resource.rewardAmount,
      minutesAdvanced: GATHER_MINUTES,
    };
  }

  private selectedResource(): ResourceNode | undefined {
    return this.resources.find((resource) => resource.id === this.selectedId);
  }

  private buildView(resource: ResourceNode, playerPosition: GridCoordinate): ContextView {
    const available = manhattanDistance(playerPosition, resource.coordinate) === 1;
    const forageNames: Record<string, string> = {
      "item.berry": "พุ่มเบอร์รี",
      "item.fiber": "กอเส้นใย",
      "item.herb": "สมุนไพรป่า",
    };
    const title =
      resource.kind === "tree"
        ? "ต้นไม้"
        : resource.kind === "stone"
          ? "ก้อนหิน"
          : forageNames[resource.rewardId] ?? "ของบนพื้น";
    const actionLabel =
      resource.kind === "tree"
        ? "เก็บไม้"
        : resource.kind === "stone"
          ? "เก็บหิน"
          : `เก็บ ${resource.rewardId.replace("item.", "")}`;
    return {
      selectedId: resource.id,
      title,
      detail: available ? "อยู่ในระยะเก็บ" : "กำลังเดินเข้าใกล้",
      actionLabel,
      actionAvailable: available,
    };
  }

  private emptyView(): ContextView {
    return {
      selectedId: null,
      title: "สำรวจพื้นที่",
      detail: "แตะต้นไม้ หิน หรือพืชเก็บเกี่ยว",
      actionLabel: null,
      actionAvailable: false,
    };
  }
}

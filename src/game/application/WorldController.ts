import {
  ORTHOGONAL_MOVE_MINUTES,
  WORLD_COLUMNS,
  WORLD_ROWS,
} from "../constants";
import type { GridCoordinate } from "../domain/grid";
import { findPathToTarget, type GridBounds, type Walkability } from "../domain/pathfinding";
import { GameClock } from "../domain/gameClock";

export interface MoveToCommand {
  type: "move-to";
  target: GridCoordinate;
}

export type WorldCommand = MoveToCommand;

export interface MovementPlan {
  status: "moving" | "arrived" | "blocked";
  destination?: GridCoordinate;
  message: string;
}

export interface MovementStep {
  status: "step" | "arrived" | "blocked";
  position: GridCoordinate;
  message?: string;
}

export class WorldController {
  private position: GridCoordinate;
  private target: GridCoordinate | null = null;
  private remainingPath: GridCoordinate[] = [];

  constructor(
    initialPosition: GridCoordinate,
    private readonly isWalkable: Walkability,
    private readonly bounds: GridBounds = { columns: WORLD_COLUMNS, rows: WORLD_ROWS },
    private readonly clock: GameClock = new GameClock(),
  ) {
    this.position = { ...initialPosition };
  }

  get playerPosition(): Readonly<GridCoordinate> {
    return this.position;
  }

  restorePosition(position: GridCoordinate): void {
    if (
      !Number.isInteger(position.x) ||
      !Number.isInteger(position.y) ||
      position.x < 0 ||
      position.y < 0 ||
      position.x >= this.bounds.columns ||
      position.y >= this.bounds.rows ||
      !this.isWalkable(position)
    ) {
      throw new Error("Restored player position must be a walkable grid tile");
    }
    this.position = { ...position };
    this.clearPlan();
  }

  dispatch(command: WorldCommand): MovementPlan {
    switch (command.type) {
      case "move-to":
        return this.planMovement(command.target);
    }
  }

  advanceMovement(): MovementStep {
    if (this.clock.isPaused) {
      return {
        status: "blocked",
        position: { ...this.position },
        message: "เกมกำลังหยุดชั่วคราว",
      };
    }
    if (this.target === null) {
      return { status: "arrived", position: { ...this.position } };
    }

    const next = this.remainingPath[0];
    if (next === undefined || !this.isWalkable(next)) {
      const replanned = findPathToTarget(
        this.position,
        this.target,
        this.isWalkable,
        this.bounds,
      );
      if (replanned === null) {
        this.clearPlan();
        return {
          status: "blocked",
          position: { ...this.position },
          message: "เส้นทางถูกปิดกั้น",
        };
      }
      this.remainingPath = replanned.slice(1);
    }

    const step = this.remainingPath.shift();
    if (step === undefined) {
      this.clearPlan();
      return { status: "arrived", position: { ...this.position } };
    }

    this.position = { ...step };
    this.clock.advance(ORTHOGONAL_MOVE_MINUTES, "movement");
    if (this.remainingPath.length === 0) {
      this.clearPlan();
      return { status: "arrived", position: { ...this.position } };
    }
    return { status: "step", position: { ...this.position } };
  }

  private planMovement(target: GridCoordinate): MovementPlan {
    const path = findPathToTarget(this.position, target, this.isWalkable, this.bounds);
    if (path === null) {
      this.clearPlan();
      return { status: "blocked", message: "ไปยังช่องนี้ไม่ได้" };
    }

    this.target = { ...target };
    this.remainingPath = path.slice(1);
    const destination = path.at(-1);
    if (this.remainingPath.length === 0 || destination === undefined) {
      this.clearPlan();
      return {
        status: "arrived",
        destination: { ...this.position },
        message: "อยู่ที่ช่องนี้แล้ว",
      };
    }
    return {
      status: "moving",
      destination: { ...destination },
      message:
        destination.x === target.x && destination.y === target.y
          ? `กำลังเดินไปช่อง ${target.x}, ${target.y}`
          : `เป้าหมายถูกกีดขวาง • เดินไปช่องข้างเคียง`,
    };
  }

  private clearPlan(): void {
    this.target = null;
    this.remainingPath = [];
  }
}

import {
  BASIC_ATTACK_COST_AP,
  PLAYER_ACTIONS_PER_TURN,
} from "../constants";
import type { GridCoordinate } from "./grid";
import type { Inventory } from "./inventory";
import type { ItemRegistry } from "./items";
import { manhattanDistance } from "./resources";

export type WeaponId = "item.sword" | "item.bow";

export interface CombatActionSlot {
  index: 0 | 1 | 2;
  actionId: "attack" | "weapon-skill" | "item";
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CombatantPosition {
  id: string;
  coordinate: GridCoordinate;
}

export type CombatActionResult =
  | {
      ok: true;
      type: "attack";
      weaponId: WeaponId;
      targetId: string;
      damage: number;
      ammoSpent: number;
      remainingAp: number;
    }
  | {
      ok: true;
      type: "guard";
      remainingAp: number;
    }
  | {
      ok: false;
      reason:
        | "no-weapon"
        | "no-ap"
        | "out-of-range"
        | "hostile-adjacent"
        | "no-ammo"
        | "wrong-weapon";
      message: string;
    };

export class Equipment {
  private weaponId: WeaponId | null = null;

  constructor(
    private readonly inventory: Inventory,
    private readonly items: ItemRegistry,
  ) {}

  get equippedWeaponId(): WeaponId | null {
    return this.weaponId;
  }

  equip(itemId: string): { ok: true } | { ok: false; reason: "not-owned" | "not-weapon" } {
    const definition = this.items.get(itemId);
    if (definition.type !== "weapon" || (itemId !== "item.sword" && itemId !== "item.bow")) {
      return { ok: false, reason: "not-weapon" };
    }
    if (this.inventory.quantity(itemId) < 1) {
      return { ok: false, reason: "not-owned" };
    }
    this.weaponId = itemId;
    return { ok: true };
  }

  unequip(): void {
    this.weaponId = null;
  }
}

export class CombatLoadout {
  private actionPoints = PLAYER_ACTIONS_PER_TURN;
  private guarded = false;

  constructor(
    private readonly inventory: Inventory,
    private readonly equipment: Equipment,
  ) {}

  get ap(): number {
    return this.actionPoints;
  }

  get isGuarded(): boolean {
    return this.guarded;
  }

  startTurn(): void {
    this.actionPoints = PLAYER_ACTIONS_PER_TURN;
    this.guarded = false;
  }

  actionSlots(): readonly CombatActionSlot[] {
    const weaponId = this.equipment.equippedWeaponId;
    return createCombatActionSlots(
      weaponId === "item.bow" ? ["SHOOT", "AIM", "ITEM"] : ["SLASH", "GUARD", "ITEM"],
    );
  }

  attack(
    player: GridCoordinate,
    target: CombatantPosition,
    hostiles: readonly CombatantPosition[],
  ): CombatActionResult {
    const weaponId = this.equipment.equippedWeaponId;
    if (weaponId === null) {
      return { ok: false, reason: "no-weapon", message: "ยังไม่ได้สวมอาวุธ" };
    }
    if (this.actionPoints < BASIC_ATTACK_COST_AP) {
      return { ok: false, reason: "no-ap", message: "Action Point ไม่พอ" };
    }

    const distance = manhattanDistance(player, target.coordinate);
    if (weaponId === "item.sword") {
      if (distance !== 1) {
        return { ok: false, reason: "out-of-range", message: "ดาบโจมตีได้ระยะ 1" };
      }
      this.actionPoints -= BASIC_ATTACK_COST_AP;
      return {
        ok: true,
        type: "attack",
        weaponId,
        targetId: target.id,
        damage: 10,
        ammoSpent: 0,
        remainingAp: this.actionPoints,
      };
    }

    if (hostiles.some((hostile) => manhattanDistance(player, hostile.coordinate) === 1)) {
      return {
        ok: false,
        reason: "hostile-adjacent",
        message: "ยิงธนูไม่ได้เมื่อมีศัตรูประชิด",
      };
    }
    if (distance < 2 || distance > 5) {
      return { ok: false, reason: "out-of-range", message: "ธนูต้องยิงในระยะ 2–5" };
    }
    if (this.inventory.quantity("item.arrow") < 1) {
      return { ok: false, reason: "no-ammo", message: "ไม่มี Arrow" };
    }

    this.inventory.remove("item.arrow", 1);
    this.actionPoints -= BASIC_ATTACK_COST_AP;
    return {
      ok: true,
      type: "attack",
      weaponId,
      targetId: target.id,
      damage: 8,
      ammoSpent: 1,
      remainingAp: this.actionPoints,
    };
  }

  guard(): CombatActionResult {
    if (this.equipment.equippedWeaponId !== "item.sword") {
      return {
        ok: false,
        reason: "wrong-weapon",
        message: "Guard ใช้ได้เมื่อสวม Sword",
      };
    }
    if (this.actionPoints < 1) {
      return { ok: false, reason: "no-ap", message: "Action Point ไม่พอ" };
    }
    this.actionPoints -= 1;
    this.guarded = true;
    return { ok: true, type: "guard", remainingAp: this.actionPoints };
  }
}

function createCombatActionSlots(
  labels: readonly [string, string, string],
): readonly CombatActionSlot[] {
  const width = 148;
  const height = 72;
  const gap = 12;
  const startX = 24;
  return labels.map((label, index) => ({
    index: index as 0 | 1 | 2,
    actionId: index === 0 ? "attack" : index === 1 ? "weapon-skill" : "item",
    label,
    x: startX + index * (width + gap),
    y: 780,
    width,
    height,
  }));
}

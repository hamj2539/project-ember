import type { Equipment } from "./combat";
import type { Inventory } from "./inventory";

const BASE_MAX_POISON_STACKS = 3;
const VENOMOUS_HEART_MAX_POISON_STACKS = 5;
const POISON_DAMAGE_PER_STACK = 2;
const VENOMOUS_HEART_HEALING_MULTIPLIER = 0.75;

export interface PoisonBuildState {
  schemaVersion: 1;
  coatingCharges: number;
  venomousHeartActive: boolean;
}

export interface PoisonedUnitState {
  unitId: string;
  health: number;
  poisonStacks: number;
}

export type ApplyCoatingResult =
  | { ok: true; charges: number }
  | {
      ok: false;
      reason: "bow-not-equipped" | "missing-coating";
      message: string;
    };

export interface PoisonHitResult {
  appliedStacks: number;
  currentStacks: number;
  maxStacks: number;
  chargesRemaining: number;
}

export interface PoisonTurnEndResult {
  damage: number;
  remainingHealth: number;
  remainingStacks: number;
}

export class PoisonBuild {
  private state: PoisonBuildState;

  constructor(
    private readonly inventory: Inventory,
    private readonly equipment: Equipment,
    savedState?: Readonly<PoisonBuildState>,
  ) {
    this.state = savedState === undefined
      ? { schemaVersion: 1, coatingCharges: 0, venomousHeartActive: false }
      : validatePoisonBuildState(savedState);
  }

  get snapshot(): Readonly<PoisonBuildState> {
    return { ...this.state };
  }

  get maxPoisonStacks(): number {
    return this.state.venomousHeartActive
      ? VENOMOUS_HEART_MAX_POISON_STACKS
      : BASE_MAX_POISON_STACKS;
  }

  get healingReceivedMultiplier(): number {
    return this.state.venomousHeartActive
      ? VENOMOUS_HEART_HEALING_MULTIPLIER
      : 1;
  }

  setVenomousHeartActive(active: boolean): void {
    this.state.venomousHeartActive = active;
  }

  applyCoating(): ApplyCoatingResult {
    if (this.equipment.equippedWeaponId !== "item.bow") {
      return {
        ok: false,
        reason: "bow-not-equipped",
        message: "ต้องสวม Bow ก่อนใช้ Poison Coating",
      };
    }
    if (this.inventory.quantity("item.poison_coating") < 1) {
      return {
        ok: false,
        reason: "missing-coating",
        message: "ไม่มี Poison Coating",
      };
    }
    this.inventory.remove("item.poison_coating", 1);
    this.state.coatingCharges = 3;
    return { ok: true, charges: this.state.coatingCharges };
  }

  applyPoisonFromBowHit(currentStacks: number): PoisonHitResult {
    if (!Number.isInteger(currentStacks) || currentStacks < 0) {
      throw new Error("Current poison stacks must be a non-negative integer");
    }
    if (
      this.equipment.equippedWeaponId !== "item.bow" ||
      this.state.coatingCharges <= 0
    ) {
      return {
        appliedStacks: 0,
        currentStacks,
        maxStacks: this.maxPoisonStacks,
        chargesRemaining: this.state.coatingCharges,
      };
    }
    const nextStacks =
      currentStacks >= this.maxPoisonStacks ? currentStacks : currentStacks + 1;
    this.state.coatingCharges -= 1;
    return {
      appliedStacks: nextStacks - currentStacks,
      currentStacks: nextStacks,
      maxStacks: this.maxPoisonStacks,
      chargesRemaining: this.state.coatingCharges,
    };
  }
}

export function resolvePoisonTurnEnd(
  unit: Readonly<PoisonedUnitState>,
): PoisonTurnEndResult {
  const validated = validatePoisonedUnitState(unit);
  const damage = validated.poisonStacks * POISON_DAMAGE_PER_STACK;
  return {
    damage,
    remainingHealth: Math.max(0, validated.health - damage),
    remainingStacks: Math.max(0, validated.poisonStacks - 1),
  };
}

export function validatePoisonBuildState(
  value: Readonly<PoisonBuildState>,
): PoisonBuildState {
  if (
    value.schemaVersion !== 1 ||
    !Number.isInteger(value.coatingCharges) ||
    value.coatingCharges < 0 ||
    typeof value.venomousHeartActive !== "boolean"
  ) {
    throw new Error("Invalid poison build state");
  }
  return { ...value };
}

export function validatePoisonedUnitState(
  value: Readonly<PoisonedUnitState>,
): PoisonedUnitState {
  if (
    typeof value.unitId !== "string" ||
    !Number.isFinite(value.health) ||
    value.health < 0 ||
    !Number.isInteger(value.poisonStacks) ||
    value.poisonStacks < 0
  ) {
    throw new Error("Invalid poisoned unit state");
  }
  return { ...value };
}

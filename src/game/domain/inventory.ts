import { INVENTORY_SLOTS } from "../constants";
import type { ItemRegistry } from "./items";

export interface InventoryStack {
  itemId: string;
  amount: number;
}

export interface ItemAmount {
  itemId: string;
  amount: number;
}

export type InventoryMutation =
  | { ok: true }
  | { ok: false; reason: "capacity" | "insufficient" | "invalid-quantity" };

export class Inventory {
  private stacks: InventoryStack[] = [];

  constructor(
    private readonly registry: ItemRegistry,
    readonly capacity = INVENTORY_SLOTS,
  ) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error("Inventory capacity must be a positive integer");
    }
  }

  get usedSlots(): number {
    return this.stacks.reduce(
      (total, stack) => total + this.registry.get(stack.itemId).slots,
      0,
    );
  }

  quantity(itemId: string): number {
    this.registry.get(itemId);
    return this.stacks
      .filter((stack) => stack.itemId === itemId)
      .reduce((total, stack) => total + stack.amount, 0);
  }

  snapshot(): readonly Readonly<InventoryStack>[] {
    return this.stacks.map((stack) => ({ ...stack }));
  }

  restore(stacks: readonly ItemAmount[]): void {
    const previous = this.stacks;
    this.stacks = [];
    const result = this.transact([], stacks);
    if (!result.ok) {
      this.stacks = previous;
      throw new Error(`Invalid restored inventory: ${result.reason}`);
    }
  }

  add(itemId: string, amount: number): InventoryMutation {
    return this.transact([], [{ itemId, amount }]);
  }

  remove(itemId: string, amount: number): InventoryMutation {
    return this.transact([{ itemId, amount }], []);
  }

  transact(
    removals: readonly ItemAmount[],
    additions: readonly ItemAmount[],
  ): InventoryMutation {
    const changes = [...removals, ...additions];
    for (const change of changes) {
      this.registry.get(change.itemId);
      if (!Number.isInteger(change.amount) || change.amount <= 0) {
        return { ok: false, reason: "invalid-quantity" };
      }
    }
    const candidate = this.stacks.map((stack) => ({ ...stack }));
    for (const removal of removals) {
      const available = candidate
        .filter((stack) => stack.itemId === removal.itemId)
        .reduce((total, stack) => total + stack.amount, 0);
      if (available < removal.amount) {
        return { ok: false, reason: "insufficient" };
      }
      let remaining = removal.amount;
      for (let index = candidate.length - 1; index >= 0 && remaining > 0; index -= 1) {
        const stack = candidate[index]!;
        if (stack.itemId !== removal.itemId) {
          continue;
        }
        const removed = Math.min(remaining, stack.amount);
        stack.amount -= removed;
        remaining -= removed;
        if (stack.amount === 0) {
          candidate.splice(index, 1);
        }
      }
    }

    for (const addition of additions) {
      const definition = this.registry.get(addition.itemId);
      let remaining = addition.amount;
      for (const stack of candidate) {
        if (stack.itemId !== addition.itemId || stack.amount >= definition.stackSize) {
          continue;
        }
        const moved = Math.min(remaining, definition.stackSize - stack.amount);
        stack.amount += moved;
        remaining -= moved;
        if (remaining === 0) {
          break;
        }
      }
      while (remaining > 0) {
        const stackAmount = Math.min(remaining, definition.stackSize);
        candidate.push({ itemId: addition.itemId, amount: stackAmount });
        remaining -= stackAmount;
      }
    }
    if (this.calculateUsedSlots(candidate) > this.capacity) {
      return { ok: false, reason: "capacity" };
    }
    this.stacks = candidate;
    return { ok: true };
  }

  private calculateUsedSlots(stacks: readonly InventoryStack[]): number {
    return stacks.reduce(
      (total, stack) => total + this.registry.get(stack.itemId).slots,
      0,
    );
  }
}

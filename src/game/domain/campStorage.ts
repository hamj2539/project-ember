import type { Inventory, InventoryMutation, InventoryStack } from "./inventory";

export class CampStorage {
  constructor(private readonly storage: Inventory) {}

  get snapshot(): readonly Readonly<InventoryStack>[] {
    return this.storage.snapshot();
  }

  get usedSlots(): number {
    return this.storage.usedSlots;
  }

  get capacity(): number {
    return this.storage.capacity;
  }

  restore(stacks: readonly InventoryStack[]): void {
    this.storage.restore(stacks);
  }

  deposit(
    backpack: Inventory,
    itemId: string,
    amount: number,
  ): InventoryMutation {
    return this.transfer(backpack, this.storage, itemId, amount);
  }

  withdraw(
    backpack: Inventory,
    itemId: string,
    amount: number,
  ): InventoryMutation {
    return this.transfer(this.storage, backpack, itemId, amount);
  }

  private transfer(
    source: Inventory,
    destination: Inventory,
    itemId: string,
    amount: number,
  ): InventoryMutation {
    if (!Number.isInteger(amount) || amount <= 0) {
      return { ok: false, reason: "invalid-quantity" };
    }
    if (source.quantity(itemId) < amount) {
      return { ok: false, reason: "insufficient" };
    }
    const sourceBefore = source.snapshot();
    const destinationBefore = destination.snapshot();
    const removal = source.remove(itemId, amount);
    if (!removal.ok) return removal;
    const addition = destination.add(itemId, amount);
    if (!addition.ok) {
      source.restore(sourceBefore);
      destination.restore(destinationBefore);
      return addition;
    }
    return { ok: true };
  }
}

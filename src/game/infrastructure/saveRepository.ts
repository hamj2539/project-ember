import type { InventoryStack } from "../domain/inventory";
import type { MiraState } from "../domain/mira";
import type { SeededRandomState } from "./seededRandom";
import type { RegionProgress } from "../domain/regionProgression";

export const SAVE_DATABASE_NAME = "project-ember";
export const SAVE_DATABASE_VERSION = 1;

export interface GameSaveData {
  schemaVersion: 1;
  savedAt: string;
  meta: {
    loopNumber: number;
    ember: number;
    chronicles?: ChronicleEntry[];
    knownBlueprintIds?: string[];
    discoveredRelicIds?: string[];
    unlockedMemoryIds?: string[];
    selectedMemoryId?: string | null;
    echoes?: LegacyEcho[];
    campaignSeed?: string;
  };
  run: {
    runId: string;
    seed: string;
    status: "active" | "dead" | "victory";
    gameMinutes: number;
    player: {
      coordinate: { x: number; y: number };
      health: number;
      nourishment: number;
      inventory: InventoryStack[];
      equippedWeaponId?: "item.sword" | "item.bow";
    };
    world: {
      currentRegionId: string;
      random: SeededRandomState;
      gatheredResourceIds?: string[];
      defeatedThreatIds?: string[];
      currentRegionIndex?: number;
      regionProgress?: RegionProgress[];
    };
    mira: MiraState | null;
    campStorage?: InventoryStack[];
    relicIds?: string[];
    buildTags?: string[];
    keyEvents?: string[];
  } | null;
}

export interface ChronicleEntry {
  id: string;
  runId: string;
  loopNumber: number;
  causeOfDeathId: string;
  buildTags: string[];
  miraRecruited: boolean;
  keyEvents: string[];
  gameMinutes: number;
  createdAt: string;
}

export interface LegacyEcho {
  id: string;
  sourceRunId: string;
  sourceLoop: number;
  buildTags: string[];
  item: InventoryStack | null;
  seenInLoop: number | null;
}

export interface DeathLock {
  schemaVersion: 1;
  runId: string;
  causeOfDeathId: string;
  createdAt: string;
}

export interface SaveStorage {
  readSlot(key: "current" | "backup" | "death-lock"): Promise<unknown>;
  commitCurrent(current: GameSaveData, previous: unknown): Promise<void>;
  writeDeathLock(lock: DeathLock): Promise<void>;
  clearDeathLock(): Promise<void>;
  clearAll(): Promise<void>;
}

export interface LoadResult {
  state: GameSaveData | null;
  source: "current" | "backup" | "empty";
  recovered: boolean;
}

export class SaveRepository {
  constructor(private readonly storage: SaveStorage) {}

  async save(state: GameSaveData): Promise<void> {
    const validated = validateGameSaveData(state);
    const previous = await this.storage.readSlot("current");
    await this.storage.commitCurrent(structuredClone(validated), previous);
  }

  async load(): Promise<LoadResult> {
    const current = await this.storage.readSlot("current");
    if (current !== undefined && current !== null) {
      try {
        return {
          state: validateGameSaveData(current),
          source: "current",
          recovered: false,
        };
      } catch {
        // Fall through to the last known-good backup.
      }
    }
    const backup = await this.storage.readSlot("backup");
    if (backup !== undefined && backup !== null) {
      const recovered = validateGameSaveData(backup);
      await this.storage.commitCurrent(structuredClone(recovered), null);
      return { state: recovered, source: "backup", recovered: true };
    }
    return { state: null, source: "empty", recovered: false };
  }

  async writeDeathLock(lock: DeathLock): Promise<void> {
    validatePlainData(lock);
    if (
      lock.schemaVersion !== 1 ||
      typeof lock.runId !== "string" ||
      typeof lock.causeOfDeathId !== "string" ||
      typeof lock.createdAt !== "string"
    ) {
      throw new Error("Invalid death lock");
    }
    await this.storage.writeDeathLock(structuredClone(lock));
  }

  async readDeathLock(): Promise<DeathLock | null> {
    const value = await this.storage.readSlot("death-lock");
    if (value === undefined || value === null) {
      return null;
    }
    validatePlainData(value);
    const lock = value as DeathLock;
    if (
      lock.schemaVersion !== 1 ||
      typeof lock.runId !== "string" ||
      typeof lock.causeOfDeathId !== "string" ||
      typeof lock.createdAt !== "string"
    ) {
      throw new Error("Invalid death lock");
    }
    return structuredClone(lock);
  }

  clearDeathLock(): Promise<void> {
    return this.storage.clearDeathLock();
  }

  reset(): Promise<void> {
    return this.storage.clearAll();
  }
}

export class IndexedDbSaveStorage implements SaveStorage {
  async readSlot(key: "current" | "backup" | "death-lock"): Promise<unknown> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("slots", "readonly");
      const request = transaction.objectStore("slots").get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => database.close();
    });
  }

  async commitCurrent(current: GameSaveData, previous: unknown): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("slots", "readwrite");
      const store = transaction.objectStore("slots");
      if (previous !== undefined && previous !== null) {
        store.put(previous, "backup");
      }
      store.put(current, "current");
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => {
        database.close();
        reject(transaction.error);
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error ?? new Error("Save transaction aborted"));
      };
    });
  }

  async writeDeathLock(lock: DeathLock): Promise<void> {
    await this.writeSlot("death-lock", lock);
  }

  async clearDeathLock(): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("slots", "readwrite");
      transaction.objectStore("slots").delete("death-lock");
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async clearAll(): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("slots", "readwrite");
      transaction.objectStore("slots").clear();
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => {
        database.close();
        reject(transaction.error);
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error ?? new Error("Save reset aborted"));
      };
    });
  }

  private async writeSlot(key: "death-lock", value: unknown): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("slots", "readwrite");
      transaction.objectStore("slots").put(value, key);
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    });
  }

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(SAVE_DATABASE_NAME, SAVE_DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("slots")) {
          database.createObjectStore("slots");
        }
        if (!database.objectStoreNames.contains("settings")) {
          database.createObjectStore("settings");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}

export function validateGameSaveData(value: unknown): GameSaveData {
  validatePlainData(value);
  if (typeof value !== "object" || value === null) {
    throw new Error("Save data must be an object");
  }
  const save = value as GameSaveData;
  if (
    save.schemaVersion !== 1 ||
    typeof save.savedAt !== "string" ||
    typeof save.meta !== "object" ||
    save.meta === null ||
    !Number.isInteger(save.meta.loopNumber) ||
    !Number.isFinite(save.meta.ember)
  ) {
    throw new Error("Invalid save header");
  }
  if (save.run !== null) {
    if (
      typeof save.run !== "object" ||
      typeof save.run.runId !== "string" ||
      typeof save.run.seed !== "string" ||
      !["active", "dead", "victory"].includes(save.run.status) ||
      !Number.isInteger(save.run.gameMinutes) ||
      save.run.gameMinutes < 0 ||
      typeof save.run.player !== "object" ||
      !Number.isFinite(save.run.player.health) ||
      !Number.isFinite(save.run.player.nourishment) ||
      !Array.isArray(save.run.player.inventory) ||
      typeof save.run.world !== "object" ||
      save.run.world.random.schemaVersion !== 1 ||
      (save.run.world.gatheredResourceIds !== undefined &&
        (!Array.isArray(save.run.world.gatheredResourceIds) ||
          !save.run.world.gatheredResourceIds.every(
            (id) => typeof id === "string",
          ))) ||
      (save.run.world.defeatedThreatIds !== undefined &&
        (!Array.isArray(save.run.world.defeatedThreatIds) ||
          !save.run.world.defeatedThreatIds.every(
            (id) => typeof id === "string",
          ))) ||
      (save.run.world.currentRegionIndex !== undefined &&
        (!Number.isInteger(save.run.world.currentRegionIndex) ||
          save.run.world.currentRegionIndex < 0 ||
          save.run.world.currentRegionIndex > 2)) ||
      (save.run.world.regionProgress !== undefined &&
        (!Array.isArray(save.run.world.regionProgress) ||
          !save.run.world.regionProgress.every(
            (region) =>
              typeof region === "object" &&
              region !== null &&
              typeof region.regionId === "string" &&
              typeof region.seed === "string" &&
              Array.isArray(region.gatheredResourceIds) &&
              region.gatheredResourceIds.every((id) => typeof id === "string") &&
              Array.isArray(region.defeatedThreatIds) &&
              region.defeatedThreatIds.every((id) => typeof id === "string"),
          ))) ||
      (save.run.campStorage !== undefined &&
        !Array.isArray(save.run.campStorage)) ||
      (save.run.relicIds !== undefined &&
        (!Array.isArray(save.run.relicIds) ||
          !save.run.relicIds.every((id) => typeof id === "string")))
    ) {
      throw new Error("Invalid run save data");
    }
  }
  return structuredClone(save);
}

export function validatePlainData(value: unknown): void {
  const seen = new Set<object>();
  const visit = (entry: unknown): void => {
    if (
      entry === null ||
      typeof entry === "string" ||
      typeof entry === "boolean"
    ) {
      return;
    }
    if (typeof entry === "number") {
      if (!Number.isFinite(entry)) throw new Error("Save contains a non-finite number");
      return;
    }
    if (typeof entry !== "object") {
      throw new Error("Save contains non-plain data");
    }
    if (seen.has(entry)) {
      throw new Error("Save contains a cycle");
    }
    seen.add(entry);
    const prototype = Object.getPrototypeOf(entry);
    if (
      !Array.isArray(entry) &&
      prototype !== Object.prototype &&
      prototype !== null
    ) {
      throw new Error("Save contains a class, DOM, or engine object");
    }
    for (const child of Object.values(entry as Record<string, unknown>)) {
      visit(child);
    }
    seen.delete(entry);
  };
  visit(value);
}

import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  applyPreferencesToDocument,
  loadPreferences,
  savePreferences,
} from "../src/game/infrastructure/preferences";

class MemoryPreferenceStorage {
  value: string | null = null;

  getItem(): string | null {
    return this.value;
  }

  setItem(_key: string, value: string): void {
    this.value = value;
  }
}

describe("game preferences", () => {
  it("uses accessible defaults for missing or corrupt data", () => {
    const storage = new MemoryPreferenceStorage();
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);
    storage.value = "{broken";
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);
  });

  it("persists audio and reduced-motion choices", () => {
    const storage = new MemoryPreferenceStorage();
    savePreferences(
      {
        audioEnabled: false,
        reducedMotion: true,
        highContrast: true,
        largeText: true,
      },
      storage,
    );
    expect(loadPreferences(storage)).toEqual({
      audioEnabled: false,
      reducedMotion: true,
      highContrast: true,
      largeText: true,
    });
  });

  it("applies high contrast without relying on color alone", () => {
    const calls: Array<[string, boolean | undefined]> = [];
    applyPreferencesToDocument(
      {
        audioEnabled: true,
        reducedMotion: false,
        highContrast: true,
        largeText: false,
      },
      {
        toggle: (token, force) => {
          calls.push([token, force]);
          return Boolean(force);
        },
      },
    );
    expect(calls).toEqual([["high-contrast", true]]);
  });
});

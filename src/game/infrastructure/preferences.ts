export interface GamePreferences {
  audioEnabled: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  largeText: boolean;
}

interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_KEY = "project-ember.preferences";
export const DEFAULT_PREFERENCES: Readonly<GamePreferences> = {
  audioEnabled: true,
  reducedMotion: false,
  highContrast: false,
  largeText: false,
};

export function loadPreferences(
  storage: PreferenceStorage = localStorage,
): GamePreferences {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) {
      return { ...DEFAULT_PREFERENCES };
    }
    const candidate = JSON.parse(raw) as Partial<GamePreferences>;
    return {
      audioEnabled:
        typeof candidate.audioEnabled === "boolean"
          ? candidate.audioEnabled
          : DEFAULT_PREFERENCES.audioEnabled,
      reducedMotion:
        typeof candidate.reducedMotion === "boolean"
          ? candidate.reducedMotion
          : DEFAULT_PREFERENCES.reducedMotion,
      highContrast:
        typeof candidate.highContrast === "boolean"
          ? candidate.highContrast
          : DEFAULT_PREFERENCES.highContrast,
      largeText:
        typeof candidate.largeText === "boolean"
          ? candidate.largeText
          : DEFAULT_PREFERENCES.largeText,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(
  preferences: GamePreferences,
  storage: PreferenceStorage = localStorage,
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}

export function applyPreferencesToDocument(
  preferences: GamePreferences,
  root: Pick<DOMTokenList, "toggle"> = document.documentElement.classList,
): void {
  root.toggle("high-contrast", preferences.highContrast);
}

export function scaledFontSize(basePixels: number): string {
  const scale = loadPreferences().largeText ? 1.18 : 1;
  return `${Math.round(basePixels * scale)}px`;
}

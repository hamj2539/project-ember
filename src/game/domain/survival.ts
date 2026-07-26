import {
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_NOURISHMENT,
} from "../constants";
import {
  type GameClock,
  type TimeAdvanceReason,
  type TimeAdvancedEvent,
} from "./gameClock";

export type NourishmentStage =
  | "nourished"
  | "hungry"
  | "weak"
  | "starving"
  | "critical";

export interface SurvivalState {
  health: number;
  nourishment: number;
  criticalMinutes: number;
}

export interface SurvivalChangedEvent {
  type: "survival-changed";
  previous: Readonly<SurvivalState>;
  current: Readonly<SurvivalState>;
  stage: NourishmentStage;
}

export type SurvivalChangedListener = (event: SurvivalChangedEvent) => void;

const NOURISHMENT_PER_GAME_MINUTE = 1 / 30;
const GATHER_ACTIVITY_MULTIPLIER = 1.5;
const CRITICAL_DAMAGE_INTERVAL_MINUTES = 10;
const CRITICAL_DAMAGE_PER_INTERVAL = 2;

export function projectedCriticalDamage(
  state: Readonly<SurvivalState>,
  minutes: number,
  reason: TimeAdvanceReason,
): number {
  const multiplier =
    reason === "gather" ? 1.5 : reason === "travel" ? 1.25 : 1;
  const rate = NOURISHMENT_PER_GAME_MINUTE * multiplier;
  const minutesUntilCritical =
    state.nourishment > 0 ? state.nourishment / rate : 0;
  const minutesAtCritical = Math.max(0, minutes - minutesUntilCritical);
  return (
    Math.floor(
      (state.criticalMinutes + minutesAtCritical) /
        CRITICAL_DAMAGE_INTERVAL_MINUTES,
    ) * CRITICAL_DAMAGE_PER_INTERVAL
  );
}

export function nourishmentStage(nourishment: number): NourishmentStage {
  if (nourishment <= 0) {
    return "critical";
  }
  if (nourishment < 10) {
    return "starving";
  }
  if (nourishment < 25) {
    return "weak";
  }
  if (nourishment < 50) {
    return "hungry";
  }
  return "nourished";
}

export class SurvivalController {
  private state: SurvivalState;
  private readonly listeners = new Set<SurvivalChangedListener>();

  constructor(
    clock: GameClock,
    initialState: Partial<SurvivalState> = {},
  ) {
    this.state = {
      health: initialState.health ?? PLAYER_MAX_HEALTH,
      nourishment: initialState.nourishment ?? PLAYER_MAX_NOURISHMENT,
      criticalMinutes: initialState.criticalMinutes ?? 0,
    };
    this.validateState(this.state);
    clock.subscribe((event) => this.onTimeAdvanced(event));
  }

  get snapshot(): Readonly<SurvivalState> {
    return { ...this.state };
  }

  get stage(): NourishmentStage {
    return nourishmentStage(this.state.nourishment);
  }

  subscribe(listener: SurvivalChangedListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  restore(state: Partial<SurvivalState>): void {
    const restored = {
      health: state.health ?? PLAYER_MAX_HEALTH,
      nourishment: state.nourishment ?? PLAYER_MAX_NOURISHMENT,
      criticalMinutes: state.criticalMinutes ?? 0,
    };
    this.validateState(restored);
    this.state = restored;
  }

  restoreNourishment(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Nourishment restoration must be positive");
    }
    const previous = this.state.nourishment;
    this.state.nourishment = Math.min(
      PLAYER_MAX_NOURISHMENT,
      this.state.nourishment + amount,
    );
    return this.state.nourishment - previous;
  }

  restoreHealth(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Health restoration must be positive");
    }
    const previous = this.state.health;
    this.state.health = Math.min(
      PLAYER_MAX_HEALTH,
      this.state.health + amount,
    );
    return this.state.health - previous;
  }

  applyDamage(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Survival damage must be positive");
    }
    const previous = { ...this.state };
    this.state.health = Math.max(0, this.state.health - amount);
    const applied = previous.health - this.state.health;
    if (applied > 0) {
      const event: SurvivalChangedEvent = {
        type: "survival-changed",
        previous,
        current: { ...this.state },
        stage: this.stage,
      };
      for (const listener of this.listeners) listener(event);
    }
    return applied;
  }

  private onTimeAdvanced(event: TimeAdvancedEvent): void {
    const previous = { ...this.state };
    const multiplier =
      event.reason === "gather"
        ? GATHER_ACTIVITY_MULTIPLIER
        : event.reason === "travel"
          ? 1.25
          : 1;
    const rate = NOURISHMENT_PER_GAME_MINUTE * multiplier;
    const minutesUntilCritical =
      this.state.nourishment > 0 ? this.state.nourishment / rate : 0;
    const minutesAtCritical = Math.max(0, event.deltaMinutes - minutesUntilCritical);

    this.state.nourishment = Math.max(
      0,
      this.state.nourishment - event.deltaMinutes * rate,
    );
    this.state.criticalMinutes += minutesAtCritical;
    const damageIntervals = Math.floor(
      this.state.criticalMinutes / CRITICAL_DAMAGE_INTERVAL_MINUTES,
    );
    if (damageIntervals > 0) {
      this.state.health = Math.max(
        0,
        this.state.health - damageIntervals * CRITICAL_DAMAGE_PER_INTERVAL,
      );
      this.state.criticalMinutes -=
        damageIntervals * CRITICAL_DAMAGE_INTERVAL_MINUTES;
    }

    const changedEvent: SurvivalChangedEvent = {
      type: "survival-changed",
      previous,
      current: { ...this.state },
      stage: this.stage,
    };
    for (const listener of this.listeners) {
      listener(changedEvent);
    }
  }

  private validateState(state: SurvivalState): void {
    if (
      !Number.isFinite(state.health) ||
      state.health < 0 ||
      state.health > PLAYER_MAX_HEALTH ||
      !Number.isFinite(state.nourishment) ||
      state.nourishment < 0 ||
      state.nourishment > PLAYER_MAX_NOURISHMENT ||
      !Number.isFinite(state.criticalMinutes) ||
      state.criticalMinutes < 0
    ) {
      throw new Error("Invalid survival state");
    }
  }
}

export function nourishmentStatusLabel(stage: NourishmentStage): string {
  const labels: Record<NourishmentStage, string> = {
    nourished: "◇ NOURISHED",
    hungry: "△ HUNGRY",
    weak: "⚠ WEAK",
    starving: "‼ STARVING",
    critical: "✚ CRITICAL",
  };
  return labels[stage];
}

import { DAY_MINUTES } from "../constants";

export type TimeAdvanceReason =
  | "movement"
  | "gather"
  | "craft"
  | "combat"
  | "travel"
  | "regional-event"
  | "rest";

export interface TimeAdvancedEvent {
  type: "time-advanced";
  previousMinutes: number;
  currentMinutes: number;
  deltaMinutes: number;
  reason: TimeAdvanceReason;
}

export interface CalendarTime {
  day: number;
  hour: number;
  minute: number;
}

export type TimeAdvancedListener = (event: TimeAdvancedEvent) => void;

export class GameClock {
  private minutes: number;
  private paused = false;
  private readonly listeners = new Set<TimeAdvancedListener>();

  constructor(initialMinutes = 0) {
    if (!Number.isInteger(initialMinutes) || initialMinutes < 0) {
      throw new Error("Initial game minutes must be a non-negative integer");
    }
    this.minutes = initialMinutes;
  }

  get totalMinutes(): number {
    return this.minutes;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get calendar(): CalendarTime {
    const minutesInDay = this.minutes % DAY_MINUTES;
    return {
      day: Math.floor(this.minutes / DAY_MINUTES) + 1,
      hour: Math.floor(minutesInDay / 60),
      minute: minutesInDay % 60,
    };
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  restore(totalMinutes: number): void {
    if (!Number.isInteger(totalMinutes) || totalMinutes < 0) {
      throw new Error("Restored game minutes must be a non-negative integer");
    }
    this.minutes = totalMinutes;
  }

  advance(minutes: number, reason: TimeAdvanceReason): TimeAdvancedEvent | null {
    if (!Number.isInteger(minutes) || minutes <= 0) {
      throw new Error("Advanced game minutes must be a positive integer");
    }
    if (this.paused) {
      return null;
    }

    const event: TimeAdvancedEvent = {
      type: "time-advanced",
      previousMinutes: this.minutes,
      currentMinutes: this.minutes + minutes,
      deltaMinutes: minutes,
      reason,
    };
    this.minutes = event.currentMinutes;
    for (const listener of this.listeners) {
      listener(event);
    }
    return event;
  }

  subscribe(listener: TimeAdvancedListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export function formatCalendarTime(calendar: CalendarTime): string {
  return `DAY ${calendar.day} • ${String(calendar.hour).padStart(2, "0")}:${String(
    calendar.minute,
  ).padStart(2, "0")}`;
}

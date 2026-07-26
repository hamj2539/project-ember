export interface RandomSource {
  next(): number;
  integer(min: number, max: number): number;
  pick<T>(values: readonly T[]): T;
  weightedPick<T>(values: readonly WeightedValue<T>[]): T;
}

export interface WeightedValue<T> {
  value: T;
  weight: number;
}

export interface SeededRandomState {
  schemaVersion: 1;
  seed: string;
  state: number;
  cursor: number;
}

export class SeededRandom implements RandomSource {
  private state: number;
  private cursor: number;

  constructor(
    readonly seed: string,
    savedState?: Readonly<SeededRandomState>,
  ) {
    if (seed.length === 0) {
      throw new Error("Random seed cannot be empty");
    }
    if (savedState === undefined) {
      this.state = hashString(seed);
      this.cursor = 0;
    } else {
      if (
        savedState.schemaVersion !== 1 ||
        savedState.seed !== seed ||
        !Number.isInteger(savedState.state) ||
        !Number.isInteger(savedState.cursor) ||
        savedState.cursor < 0
      ) {
        throw new Error("Invalid seeded random state");
      }
      this.state = savedState.state >>> 0;
      this.cursor = savedState.cursor;
    }
  }

  get snapshot(): Readonly<SeededRandomState> {
    return {
      schemaVersion: 1,
      seed: this.seed,
      state: this.state,
      cursor: this.cursor,
    };
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    this.cursor += 1;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  }

  integer(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new Error("Random integer bounds must be valid integers");
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  pick<T>(values: readonly T[]): T {
    if (values.length === 0) {
      throw new Error("Cannot pick from an empty list");
    }
    return values[this.integer(0, values.length - 1)]!;
  }

  weightedPick<T>(values: readonly WeightedValue<T>[]): T {
    if (
      values.length === 0 ||
      values.some((entry) => !Number.isFinite(entry.weight) || entry.weight <= 0)
    ) {
      throw new Error("Weighted values must have positive finite weights");
    }
    const total = values.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = this.next() * total;
    for (const entry of values) {
      roll -= entry.weight;
      if (roll < 0) {
        return entry.value;
      }
    }
    return values.at(-1)!.value;
  }
}

function hashString(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

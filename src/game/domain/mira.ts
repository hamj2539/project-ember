export type MiraEventStatus =
  | "unencountered"
  | "awaiting-choice"
  | "recruited"
  | "declined";

export interface MiraState {
  schemaVersion: 1;
  status: MiraEventStatus;
  trust: 0 | 1 | 2 | 3;
  capabilityTags: string[];
}

export type MiraChoiceResult =
  | {
      ok: true;
      status: "recruited" | "declined";
      message: string;
      unlockedTags: readonly string[];
    }
  | {
      ok: false;
      reason: "choice-unavailable";
      message: string;
    };

export class MiraController {
  private state: MiraState;

  constructor(savedState?: Readonly<MiraState>) {
    this.state =
      savedState === undefined
        ? {
            schemaVersion: 1,
            status: "unencountered",
            trust: 0,
            capabilityTags: [],
          }
        : validateMiraState(savedState);
  }

  get snapshot(): Readonly<MiraState> {
    return {
      ...this.state,
      capabilityTags: [...this.state.capabilityTags],
    };
  }

  restore(savedState: Readonly<MiraState>): void {
    this.state = validateMiraState(savedState);
  }

  beginEncounter(): string {
    if (this.state.status === "unencountered") {
      this.state.status = "awaiting-choice";
    }
    if (this.state.status === "awaiting-choice") {
      return "Mira ติดอยู่ในใยแมงมุม • ช่วยเธอหรือจากไป";
    }
    if (this.state.status === "recruited") {
      return "Mira เข้าร่วมแคมป์แล้ว";
    }
    return "Mira จากพื้นที่นี้ไปแล้ว";
  }

  chooseHelp(): MiraChoiceResult {
    if (this.state.status !== "awaiting-choice") {
      return this.unavailableChoice();
    }
    this.state.status = "recruited";
    this.state.trust = 1;
    this.state.capabilityTags = ["alchemy"];
    return {
      ok: true,
      status: "recruited",
      message: "ช่วย Mira สำเร็จ • ปลดล็อก Alchemy",
      unlockedTags: ["alchemy"],
    };
  }

  chooseLeave(): MiraChoiceResult {
    if (this.state.status !== "awaiting-choice") {
      return this.unavailableChoice();
    }
    this.state.status = "declined";
    this.state.trust = 0;
    this.state.capabilityTags = [];
    return {
      ok: true,
      status: "declined",
      message: "คุณเลือกจากไป • Mira ออกจากพื้นที่",
      unlockedTags: [],
    };
  }

  changeTrust(delta: number): 0 | 1 | 2 | 3 {
    if (!Number.isInteger(delta)) {
      throw new Error("Trust change must be an integer");
    }
    const next = Math.max(0, Math.min(3, this.state.trust + delta));
    this.state.trust = next as 0 | 1 | 2 | 3;
    return this.state.trust;
  }

  private unavailableChoice(): MiraChoiceResult {
    return {
      ok: false,
      reason: "choice-unavailable",
      message: "เหตุการณ์ Mira ถูกตัดสินแล้ว",
    };
  }
}

export function validateMiraState(value: Readonly<MiraState>): MiraState {
  const statuses: readonly MiraEventStatus[] = [
    "unencountered",
    "awaiting-choice",
    "recruited",
    "declined",
  ];
  if (
    value.schemaVersion !== 1 ||
    !statuses.includes(value.status) ||
    !Number.isInteger(value.trust) ||
    value.trust < 0 ||
    value.trust > 3 ||
    !Array.isArray(value.capabilityTags) ||
    !value.capabilityTags.every((tag) => typeof tag === "string") ||
    (value.status === "recruited" &&
      !value.capabilityTags.includes("alchemy"))
  ) {
    throw new Error("Invalid Mira state");
  }
  return {
    ...value,
    trust: value.trust,
    capabilityTags: [...value.capabilityTags],
  };
}

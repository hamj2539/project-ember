import {
  type GameSaveData,
  type SaveRepository,
} from "../infrastructure/saveRepository";

export type SaveTrigger =
  | "region-change"
  | "craft"
  | "recruitment"
  | "combat-end"
  | "combat-start"
  | "camp-build"
  | "important-loot"
  | "death"
  | "victory"
  | "visibility-change"
  | "manual";

export class SaveCoordinator {
  private pending: Promise<void> = Promise.resolve();

  constructor(private readonly repository: SaveRepository) {}

  save(trigger: SaveTrigger, state: GameSaveData): Promise<void> {
    void trigger;
    this.pending = this.pending.then(() => this.repository.save(state));
    return this.pending;
  }
}

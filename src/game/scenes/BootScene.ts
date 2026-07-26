import Phaser from "phaser";
import {
  IndexedDbSaveStorage,
  SaveRepository,
} from "../infrastructure/saveRepository";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    this.load.image("forest-backdrop", "/assets/forest-backdrop.png");
    for (const sprite of [
      "survivor",
      "wolf",
      "spider",
      "matriarch",
      "tree",
      "stone",
      "berry",
      "herb",
      "camp",
      "cave",
      "mira",
      "echo",
      "poison-fx",
      "relic-fx",
      "slash-fx",
      "arrow-impact-fx",
    ]) {
      this.load.image(sprite, `/assets/sprites/${sprite}.webp`);
    }
  }

  create(): void {
    void this.routeFromPersistence();
  }

  private async routeFromPersistence(): Promise<void> {
    try {
      const repository = new SaveRepository(new IndexedDbSaveStorage());
      const deathLock = await repository.readDeathLock();
      if (deathLock !== null) {
        this.scene.start("death", { recover: true });
        return;
      }
      const loaded = await repository.load();
      if (loaded.state?.run?.status === "active") {
        this.scene.start("world", { restoredState: loaded.state });
      } else {
        this.scene.start("memory");
      }
    } catch {
      this.scene.start("memory");
    }
  }
}

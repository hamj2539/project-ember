import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "./game/constants";
import { BootScene } from "./game/scenes/BootScene";
import { WorldScene } from "./game/scenes/WorldScene";
import { CombatScene } from "./game/scenes/CombatScene";
import { CaveScene } from "./game/scenes/CaveScene";
import { DeathScene } from "./game/scenes/DeathScene";
import { MemoryScene } from "./game/scenes/MemoryScene";
import { MenuScene } from "./game/scenes/MenuScene";
import { VictoryScene } from "./game/scenes/VictoryScene";
import "./styles/main.css";
import {
  applyPreferencesToDocument,
  loadPreferences,
} from "./game/infrastructure/preferences";

applyPreferencesToDocument(loadPreferences());

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game-container",
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: "#17211f",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    BootScene,
    WorldScene,
    CombatScene,
    CaveScene,
    DeathScene,
    MemoryScene,
    MenuScene,
    VictoryScene,
  ],
});

const orientation = window.matchMedia("(orientation: landscape) and (max-height: 600px)");
const overlay = document.querySelector<HTMLElement>("#rotate-overlay");

function syncOrientation(): void {
  const blocked = orientation.matches;
  overlay?.classList.toggle("visible", blocked);
  game.loop[blocked ? "sleep" : "wake"]();
}

orientation.addEventListener("change", syncOrientation);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    game.loop.sleep();
  } else if (!orientation.matches) {
    game.loop.wake();
  }
});
syncOrientation();

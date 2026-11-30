import type Phaser from "phaser";
import type { GameBridge, VirtualStick } from "./bridge";
import type { QuestStore } from "../state/quest";

export interface GameContext {
  bridge: GameBridge;
  store: QuestStore;
  look: "boy" | "girl";
  stick: VirtualStick;
  /** Kunci scene dunia yang dimainkan. */
  scene: string;
}

const KEY = "sq-ctx";

export function setContext(game: Phaser.Game, ctx: GameContext) {
  game.registry.set(KEY, ctx);
}

export function getContext(scene: Phaser.Scene): GameContext {
  const ctx = scene.game.registry.get(KEY) as GameContext | undefined;
  if (!ctx) throw new Error("GameContext belum di-set");
  return ctx;
}

/** Aset SVG dirender 2x agar tajam di layar HP ber-DPI tinggi. */
export const ART_SCALE = 2;

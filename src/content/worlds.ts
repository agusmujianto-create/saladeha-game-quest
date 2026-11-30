import lostRiver from "./quests/lost-river.json";
import wiltingForest from "./quests/wilting-forest.json";
import type { QuestDef } from "../state/quest";

export interface WorldDef {
  id: string;
  name: string;
  theme: string;
  emoji: string;
  /** Kunci scene Phaser. */
  scene: "LostRiver" | "ScienceForest";
  quest: QuestDef;
  /** Quest yang harus selesai dulu (null = terbuka). */
  requires: string | null;
}

export const WORLDS: WorldDef[] = [
  { id: "islamic-village", name: "Islamic Village", theme: "Ilmu Diniyah & akhlak", emoji: "🕌", scene: "LostRiver", quest: lostRiver as QuestDef, requires: null },
  { id: "science-forest", name: "Science Forest", theme: "Sains & penjelajahan", emoji: "🌳", scene: "ScienceForest", quest: wiltingForest as QuestDef, requires: "lost-river" },
];

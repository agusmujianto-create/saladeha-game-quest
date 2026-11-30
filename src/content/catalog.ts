import fiqih4 from "./packages/k4-fiqih.json";
import ipas4 from "./packages/k4-ipas.json";
import villageHariRaya from "./quests/village-hariraya.json";
import villageRiver from "./quests/village-river.json";
import forestBuah from "./quests/forest-buah.json";
import forestLayu from "./quests/forest-layu.json";
import valleyHikmah from "./quests/valley-hikmah.json";
import type { QuestDef } from "../state/quest";
import type { Level, PublicQuestion } from "../exam/types";

export interface WorldDef {
  id: string;
  name: string;
  emoji: string;
  /** Kunci scene Phaser. */
  scene: "LostRiver" | "ScienceForest" | "WisdomValley";
  /** Level kesulitan permainan dunia ini. */
  tier: string;
}

export const WORLDS: Record<string, WorldDef> = {
  "islamic-village": { id: "islamic-village", name: "Islamic Village", emoji: "🕌", scene: "LostRiver", tier: "Dipandu panah, jarak dekat" },
  "science-forest": { id: "science-forest", name: "Science Forest", emoji: "🌳", scene: "ScienceForest", tier: "Tanpa panah, kawanan lebah, 3 nyawa" },
  "wisdom-valley": { id: "wisdom-valley", name: "Lembah Hikmah", emoji: "⛰️", scene: "WisdomValley", tier: "Labirin tebing, teka-teki dorong batu" },
};

export const QUESTS: Record<string, QuestDef> = Object.fromEntries(
  [villageHariRaya, villageRiver, forestBuah, forestLayu, valleyHikmah].map((q) => [q.id, q as QuestDef]),
);

/** Isi paket seperti yang disimpan di bank soal (tanpa kunci jawaban). */
export interface PackageDef {
  package_id: string;
  title: string;
  grade: number;
  subject: string;
  subject_label: string;
  duration_minutes: number;
  review_status: string;
  scoring_config: { weights: Record<Level | "proses", number> };
  levels: Array<{ level: Level; quest: string }>;
  questions: PublicQuestion[];
}

export const PACKAGES: PackageDef[] = [fiqih4 as PackageDef, ipas4 as PackageDef];

export const LEVEL_INFO: Record<Level, { name: string; stars: string; desc: string }> = {
  mudah: { name: "Penjelajah", stars: "⭐", desc: "Mengingat & memahami" },
  menengah: { name: "Penolong", stars: "⭐⭐", desc: "Menerapkan ilmu" },
  hots: { name: "Pemecah Masalah", stars: "⭐⭐⭐", desc: "Menganalisis & menilai (HOTS)" },
};

export function questsFor(pkg: PackageDef) {
  return pkg.levels.map(({ level, quest }) => {
    const def = QUESTS[quest];
    if (!def) throw new Error(`Misi ${quest} tidak ditemukan`);
    const world = WORLDS[def.world];
    if (!world) throw new Error(`Dunia ${def.world} tidak ditemukan`);
    return { level, quest: def, world };
  });
}

/** Profil tampilan per jenjang. Kelas 1–2 dibacakan otomatis dan hurufnya lebih besar. */
export function gradeProfile(grade: number) {
  return { autoRead: grade <= 2, large: grade <= 2, band: grade <= 2 ? "1-2" : grade <= 4 ? "3-4" : "5-6" };
}

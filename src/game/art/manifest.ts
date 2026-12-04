import { characterSvg, type Dir, type Look } from "./characters";
import * as env from "./environment";
import * as forest from "./forest";
import * as items from "./items";
import * as valley from "./valley";

/**
 * Manifest aset. Kunci di sini adalah kontrak: saat aset final (PNG/WebP)
 * datang dari ilustrator, cukup ganti nilainya jadi path file di
 * /assets/quest/... — kode scene tidak perlu diubah.
 */

const entries: Record<string, string> = {
  "grass-0": env.grassTile(0),
  "grass-1": env.grassTile(1),
  "water-dirty": env.waterTile(false),
  "water-clean": env.waterTile(true),
  "tree-0": env.tree(0),
  "tree-1": env.tree(1),
  bush: env.bush(),
  rock: env.rock(),
  "house-red": env.house("#e0694a"),
  "house-blue": env.house("#4b7fc9"),
  "house-orange": env.house("#e89a3a"),
  masjid: env.masjid(),
  wudhu: env.wudhu(),
  "garden-dry": env.garden(false),
  "garden-green": env.garden(true),
  bridge: env.bridge(),
  "trash-bottle": env.trash("bottle"),
  "trash-can": env.trash("can"),
  "trash-banana": env.trash("banana"),
  bin: env.bin(),
  filter: env.filterStation(),
  marker: env.marker(),
  sparkle: env.sparkle(),
  fence: env.fence(),
  arrow: env.arrow(),
  // Science Forest
  "grass-dry": forest.grassDryTile(),
  "ftree-dry-0": forest.forestTree(true, 0),
  "ftree-dry-1": forest.forestTree(true, 1),
  "ftree-0": forest.forestTree(false, 0),
  "ftree-1": forest.forestTree(false, 1),
  "research-hut": forest.researchHut(),
  "solar-dirty": forest.solarPanel(true),
  "solar-clean": forest.solarPanel(false),
  pump: forest.pump(),
  sapling: forest.sapling(),
  "plot-bare": forest.plot(false),
  "plot-planted": forest.plot(true),
  mushroom: forest.mushroom(),
  log: forest.log(),
  signpost: forest.signpost(),
  "part-root": forest.plantPart("root"),
  "part-leaf": forest.plantPart("leaf"),
  "part-flower": forest.plantPart("flower"),
  // ikon soal
  "item-rice": items.riceSack(),
  "item-ball": items.ball(),
  "item-shirt": items.shirt(),
  "item-book": items.book(),
  "item-chair": items.chair(),
  "item-window": items.windowPane(),
  "item-board": items.board(),
  // Lembah Hikmah & bahaya
  "stone-floor": valley.stoneFloor(),
  cliff: valley.cliff(),
  boulder: valley.boulder(),
  "plate-up": valley.plate(false),
  "plate-down": valley.plate(true),
  "gate-closed": valley.gate(false),
  "gate-open": valley.gate(true),
  crystal: valley.crystal(false),
  "crystal-glow": valley.crystal(true),
  bee: valley.bee(),
  hive: valley.hive(),
  "fruit-basket": valley.fruitBasket(),
};

const PLAYABLE: Look[] = ["boy", "girl"];
const NPCS: Look[] = ["imam", "scientist", "villager", "guardian", "engineer", "farmer", "sage", "ranger"];
const DIRS: Dir[] = ["down", "up", "side"];

for (const look of PLAYABLE) for (const dir of DIRS) for (let f = 0; f < 4; f++) entries[`${look}-${dir}-${f}`] = characterSvg(look, dir, f);
for (const look of NPCS) for (let f = 0; f < 2; f++) entries[`${look}-down-${f}`] = characterSvg(look, "down", f);

export const ASSET_KEYS = Object.keys(entries);

export function artUrl(key: string): string {
  const s = entries[key];
  if (!s) throw new Error(`Aset tidak dikenal: ${key}`);
  return s.startsWith("<svg") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}` : s;
}

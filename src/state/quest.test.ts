import { describe, expect, it } from "vitest";
import { QuestStore, type QuestDef } from "./quest";
import { QUESTS } from "../content/catalog";

const def: QuestDef = {
  id: "t",
  world: "wisdom-valley",
  title: "uji",
  intro: "",
  xp_per_step: 50,
  xp_completion_bonus: 100,
  npcs: [{ id: "a", name: "A", look: "sage", x: 0, y: 0 }],
  objects: [],
  idle: {},
  steps: [
    { id: "s1", kind: "talk", target: "a", objective: "", ask: 1 },
    { id: "s2", kind: "puzzle", puzzle: "x", objective: "" },
    { id: "s3", kind: "talk", target: "a", objective: "", ask: 1 },
  ],
};

describe("QuestStore teka-teki", () => {
  it("teka-teki pada langkah aktif menyelesaikan langkah", () => {
    const s = new QuestStore(def);
    s.finishEncounter("s1");
    s.solvePuzzle("x");
    expect(s.get().stepIndex).toBe(2);
    expect(s.get().effects).toContain("puzzle:x");
  });

  it("teka-teki yang dipecahkan lebih awal dilewati otomatis", () => {
    const s = new QuestStore(def);
    s.solvePuzzle("x");
    expect(s.get().stepIndex).toBe(0);
    s.finishEncounter("s1");
    expect(s.get().stepIndex).toBe(2);
    expect(s.get().xp).toBe(100);
  });

  it("slot soal dihitung lintas langkah teka-teki", () => {
    const s = new QuestStore(def);
    expect(s.slotStart(2)).toBe(1);
    expect(s.totalSlots()).toBe(2);
  });
});

describe("konten misi", () => {
  it("misi level 2 & 3 tanpa panah; level 3 punya teka-teki; level 2 punya lebah", () => {
    for (const q of Object.values(QUESTS)) {
      if (q.world === "islamic-village") expect(q.guide, q.id).not.toBe(false);
      else expect(q.guide, q.id).toBe(false);
      if (q.world === "science-forest") expect(q.hazards?.length, q.id).toBeGreaterThan(0);
      if (q.world === "wisdom-valley") expect(q.steps.some((st) => st.kind === "puzzle"), q.id).toBe(true);
    }
  });
});

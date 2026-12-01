import { describe, expect, it } from "vitest";
import { isCorrect, scoreExam, type KeyedQuestion, type ScoringConfig } from "./scoring";
import { questsFor } from "../content/catalog";
import { PACKAGES } from "../content/dev-packages";
import devKeys from "../content/dev-keys/dev-keys.json";

const cfg: ScoringConfig = { weights: { mudah: 40, menengah: 30, hots: 20, proses: 10 } };

const qs: KeyedQuestion[] = [
  { id: "m1", level: "mudah", question_type: "single_choice", correct: "A" },
  { id: "m2", level: "mudah", question_type: "true_false", correct: "true" },
  { id: "n1", level: "menengah", question_type: "ordering", correct: ["A", "B", "C"] },
  { id: "n2", level: "menengah", question_type: "single_choice", correct: "B" },
  { id: "h1", level: "hots", question_type: "multiple_choice", correct: ["A", "C"] },
];

describe("isCorrect", () => {
  it("mengurutkan harus urutan persis", () => {
    expect(isCorrect(qs[2], { selected: ["A", "B", "C"] })).toBe(true);
    expect(isCorrect(qs[2], { selected: ["B", "A", "C"] })).toBe(false);
  });
  it("jawaban ganda: himpunan persis, urutan bebas", () => {
    expect(isCorrect(qs[4], { selected: ["C", "A"] })).toBe(true);
    expect(isCorrect(qs[4], { selected: ["A"] })).toBe(false);
    expect(isCorrect(qs[4], { selected: ["A", "B", "C"] })).toBe(false);
  });
  it("tidak menjawab = salah", () => {
    expect(isCorrect(qs[0], undefined)).toBe(false);
  });
});

describe("scoreExam berbobot per level", () => {
  it("semua benar = 100", () => {
    const r = scoreExam(qs, { m1: { selected: "A" }, m2: { selected: "true" }, n1: { selected: ["A", "B", "C"] }, n2: { selected: "B" }, h1: { selected: ["A", "C"] } }, cfg);
    expect(r.score).toBe(100);
  });

  it("dihitung manual: mudah 100%, menengah 50%, HOTS 0% → (100×40 + 50×30 + 0×20) / 90 = 61,11", () => {
    const r = scoreExam(qs, { m1: { selected: "A" }, m2: { selected: "true" }, n1: { selected: ["C", "B", "A"] }, n2: { selected: "B" }, h1: { selected: ["A"] } }, cfg);
    expect(r.score).toBe(61.11);
    expect(r.breakdown.map((b) => [b.level, b.correct, b.total])).toEqual([
      ["mudah", 2, 2],
      ["menengah", 1, 2],
      ["hots", 0, 1],
    ]);
    expect(r.process_measured).toBe(false);
  });

  it("tidak menjawab = 0", () => {
    const r = scoreExam(qs, {}, cfg);
    expect(r.score).toBe(0);
    expect(r.answered).toBe(0);
  });
});

describe("konten paket", () => {
  for (const pkg of PACKAGES) {
    it(`${pkg.package_id}: jumlah slot misi = jumlah soal tiap level, semua soal punya kunci`, () => {
      for (const { level, quest } of questsFor(pkg)) {
        const n = pkg.questions.filter((q) => q.level === level).length;
        const slots = quest.steps.reduce((s, st) => s + (st.ask ?? 0), 0);
        expect(slots, `${pkg.package_id}/${level}`).toBe(n);
      }
      for (const q of pkg.questions) expect((devKeys.keys as Record<string, unknown>)[q.id], q.id).toBeDefined();
    });
  }
});

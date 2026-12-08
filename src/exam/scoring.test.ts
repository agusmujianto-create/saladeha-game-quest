import { describe, expect, it } from "vitest";
import { isCorrect, scoreExam, type KeyedQuestion, type ScoringConfig } from "./scoring";
import { questsFor } from "../content/catalog";
import { PACKAGES, PRIVATE_KEYS } from "../content/dev-packages";
import { planSlots } from "../state/quest";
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
  const keys = { ...(devKeys.keys as Record<string, unknown>), ...PRIVATE_KEYS };
  for (const pkg of PACKAGES) {
    it(`${pkg.package_id}: tiap level punya misi yang bertanya, semua soal punya kunci yang valid`, () => {
      for (const { level, quest } of questsFor(pkg)) {
        const n = pkg.questions.filter((q) => q.level === level).length;
        expect(n, `${pkg.package_id}/${level} tanpa soal`).toBeGreaterThan(0);
        const plan = planSlots(quest.steps, n);
        expect(plan.reduce((a, b) => a + b, 0), `${pkg.package_id}/${level}`).toBe(n);
      }
      for (const q of pkg.questions) {
        const k = keys[q.id] as { correct: string | string[] } | undefined;
        expect(k, q.id).toBeDefined();
        const values = q.options.map((o) => o.value);
        for (const v of Array.isArray(k!.correct) ? k!.correct : [k!.correct]) expect(values, `${q.id} kunci ${v}`).toContain(v);
      }
    });
  }
});

describe("paket latihan (lapis luar)", () => {
  const files = import.meta.glob<{
    package_id: string;
    grade: number;
    questions: Array<{ id: string; level: string; question_type: string; question_text: string; options: Array<{ value: string }>; puzzle?: { kind: string; say: string; [k: string]: unknown }; correct: string | string[]; explain: string }>;
  }>("../content/practice/*.json", { eager: true, import: "default" });
  const all = Object.values(files);

  it("ada latihan untuk kelas 1 (logika ABK) dan 2–6, tiap paket punya 3 level dan kunci + pembahasan yang valid", () => {
    expect(new Set(all.map((p) => p.grade))).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    for (const p of all) {
      for (const lv of ["mudah", "menengah", "hots"]) expect(p.questions.some((q) => q.level === lv), `${p.package_id}/${lv}`).toBe(true);
      for (const q of p.questions) {
        if (q.question_type === "puzzle") continue; // divalidasi di tes logika ABK
        expect(q.options.map((o) => o.value), q.id).toContain(q.correct);
        expect(q.explain.length, q.id).toBeGreaterThan(5);
      }
    }
  });

  it("soal logika ABK: kunci selaras dengan isi gambar & dinilai benar/salah dengan tepat", () => {
    const abk = all.find((p) => p.package_id === "lat-abk-logika")!;
    expect(abk.questions.length).toBeGreaterThanOrEqual(9);
    const kinds = new Set(abk.questions.map((q) => q.puzzle?.kind));
    expect(kinds).toEqual(new Set(["match", "order", "pattern", "group"]));
    for (const q of abk.questions) {
      const pz = q.puzzle as any;
      const key = q.correct as string[];
      expect(q.question_type, q.id).toBe("puzzle");
      expect(pz.say.length, q.id).toBeGreaterThan(5);
      if (pz.kind === "match") expect(key.length).toBe(pz.left.length);
      if (pz.kind === "order") expect([...key].sort()).toEqual(pz.items.map((_: unknown, i: number) => String(i)));
      if (pz.kind === "pattern") expect(Number(key[0])).toBeLessThan(pz.choices.length);
      if (pz.kind === "group") expect(key.length).toBe(pz.items.length);
      const kq = { id: q.id, level: q.level as "mudah", question_type: "puzzle" as const, correct: key };
      expect(isCorrect(kq, { selected: key }), q.id).toBe(true);
      expect(isCorrect(kq, { selected: [...key].reverse().concat("x") }), q.id).toBe(false);
    }
  });

  it("tidak ada soal latihan yang sama persis dengan soal UAS privat", () => {
    const real = import.meta.glob<{ questions: Array<{ question_text: string }> }>("../content/private/packages/*.json", { eager: true, import: "default" });
    const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
    const set = new Set(Object.values(real).flatMap((p) => p.questions.map((q) => norm(q.question_text))));
    const dup = all.flatMap((p) => p.questions.filter((q) => set.has(norm(q.question_text))).map((q) => q.id));
    expect(dup).toEqual([]);
  });
});

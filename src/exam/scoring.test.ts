import { describe, expect, it } from "vitest";
import { scoreExam, type KeyedQuestion } from "./scoring";

const qs: KeyedQuestion[] = [
  { id: "a", subject: "diniyah", correct: "A", weight: 1 },
  { id: "b", subject: "diniyah", correct: "B", weight: 2 },
  { id: "c", subject: "science", correct: "true", weight: 1 },
  { id: "d", subject: "science", correct: "C", weight: 1 },
];

describe("scoreExam", () => {
  it("semua benar = 100", () => {
    const r = scoreExam(qs, { a: { selected: "A" }, b: { selected: "B" }, c: { selected: "true" }, d: { selected: "C" } });
    expect(r.score).toBe(100);
    expect(r.answered).toBe(4);
  });

  it("bobot dihitung: benar a(1)+c(1) dari total 5 = 40", () => {
    const r = scoreExam(qs, { a: { selected: "A" }, b: { selected: "A" }, c: { selected: "true" }, d: { selected: "A" } });
    expect(r.score).toBe(40);
    expect(r.breakdown.find((x) => x.subject === "diniyah")).toEqual({ subject: "diniyah", earned: 1, max: 3, percent: 33.33 });
    expect(r.breakdown.find((x) => x.subject === "science")).toEqual({ subject: "science", earned: 1, max: 2, percent: 50 });
  });

  it("tidak menjawab = 0, tidak dihitung terjawab", () => {
    const r = scoreExam(qs, {});
    expect(r.score).toBe(0);
    expect(r.answered).toBe(0);
    expect(r.total).toBe(4);
  });

  it("paket kosong tidak membagi nol", () => {
    expect(scoreExam([], {}).score).toBe(0);
  });
});

import { LEVELS, type AnswerPayload, type ExamResult, type Level, type LevelBreakdown, type QuestionType } from "./types";

export interface KeyedQuestion {
  id: string;
  level: Level;
  question_type: QuestionType;
  correct: string | string[];
}

export interface ScoringConfig {
  weights: Record<Level | "proses", number>;
}

const asArray = (v: string | string[]) => (Array.isArray(v) ? v : [v]);

/** Benar/salah per butir. Mengurutkan dan jawaban ganda dinilai utuh (tanpa nilai parsial). */
export function isCorrect(q: KeyedQuestion, a: AnswerPayload | undefined): boolean {
  if (!a) return false;
  const want = asArray(q.correct);
  const got = asArray(a.selected);
  if (q.question_type === "puzzle") return want.length === got.length && want.every((v, i) => got[i] === v);
  if (q.question_type === "ordering") return want.length === got.length && want.every((v, i) => got[i] === v);
  if (q.question_type === "multiple_choice") return want.length === got.length && want.every((v) => got.includes(v));
  return got.length === 1 && got[0] === want[0];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Nilai akademik = Σ(persen benar level × bobot level) / Σ bobot yang diukur.
 * Fungsi murni: versi server (RPC finalize) harus menghasilkan angka yang sama.
 * Komponen "proses" belum diukur di prototype, jadi bobotnya tidak ikut dihitung.
 */
export function scoreExam(questions: KeyedQuestion[], answers: Record<string, AnswerPayload>, config: ScoringConfig): ExamResult {
  const breakdown: LevelBreakdown[] = [];
  let weighted = 0;
  let weightSum = 0;

  for (const level of LEVELS) {
    const qs = questions.filter((q) => q.level === level);
    if (!qs.length) continue;
    const correct = qs.filter((q) => isCorrect(q, answers[q.id])).length;
    const percent = round2((correct / qs.length) * 100);
    const weight = config.weights[level];
    breakdown.push({ level, correct, total: qs.length, percent, weight });
    weighted += percent * weight;
    weightSum += weight;
  }

  return {
    status: "graded",
    score: weightSum === 0 ? 0 : round2(weighted / weightSum),
    breakdown,
    answered: questions.filter((q) => answers[q.id]).length,
    total: questions.length,
    process_measured: false,
  };
}

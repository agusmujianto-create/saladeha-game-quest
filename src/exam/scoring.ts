import type { AnswerPayload, ExamResult, Subject, SubjectBreakdown } from "./types";

export interface KeyedQuestion {
  id: string;
  subject: Subject;
  correct: string;
  weight: number;
}

/**
 * Skor berbobot 0–100, dibulatkan 2 desimal.
 * Fungsi murni: versi server (RPC finalize) harus menghasilkan angka yang sama.
 */
export function scoreExam(questions: KeyedQuestion[], answers: Record<string, AnswerPayload>): ExamResult {
  const bySubject = new Map<Subject, { earned: number; max: number }>();
  let earned = 0;
  let max = 0;
  let answered = 0;

  for (const q of questions) {
    const a = answers[q.id];
    const gain = a && a.selected === q.correct ? q.weight : 0;
    if (a) answered++;
    earned += gain;
    max += q.weight;
    const s = bySubject.get(q.subject) ?? { earned: 0, max: 0 };
    s.earned += gain;
    s.max += q.weight;
    bySubject.set(q.subject, s);
  }

  const pct = (e: number, m: number) => (m === 0 ? 0 : Math.round((e / m) * 10000) / 100);
  const breakdown: SubjectBreakdown[] = [...bySubject.entries()].map(([subject, v]) => ({
    subject,
    earned: v.earned,
    max: v.max,
    percent: pct(v.earned, v.max),
  }));

  return { status: "graded", score: pct(earned, max), breakdown, answered, total: questions.length };
}

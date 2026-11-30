import questionsFile from "../content/exam-package.json";
import answerKey from "../content/dev-answer-key.json";
import { scoreExam, type KeyedQuestion } from "./scoring";
import type { AnswerPayload, ExamAdapter, ExamResult, ExamSession, PublicQuestion } from "./types";

/**
 * Adapter DEV: meniru kontrak RPC Supabase (start / submit / finalize)
 * agar game bisa dikembangkan tanpa backend. Kunci jawaban hanya
 * dipakai di finalize(), tidak pernah dikembalikan ke UI.
 *
 * Simulasi jaringan: latensi acak dan kegagalan sesekali, supaya
 * alur "menyimpan / gagal / coba lagi" ikut teruji.
 */

const STORAGE = "sq-dev-session";

interface Stored {
  session_id: string;
  answers: Record<string, AnswerPayload>;
  seenKeys: string[];
  graded?: ExamResult;
}

function load(): Stored | null {
  try {
    const raw = localStorage.getItem(STORAGE);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

function save(s: Stored) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(s));
  } catch {
    /* mode privat: sesi tetap jalan di memori */
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class LocalDevExamAdapter implements ExamAdapter {
  private mem: Stored | null = null;
  constructor(private opts: { failRate?: number } = {}) {}

  private async network() {
    await wait(150 + Math.random() * 350);
    if (Math.random() < (this.opts.failRate ?? 0)) throw new Error("Jaringan terputus (simulasi)");
  }

  async start(packageId: string): Promise<ExamSession> {
    await this.network();
    if (packageId !== questionsFile.package_id) throw new Error("Paket tidak ditemukan");
    const existing = this.mem ?? load();
    const s: Stored = existing ?? { session_id: crypto.randomUUID(), answers: {}, seenKeys: [] };
    this.mem = s;
    save(s);
    return {
      session_id: s.session_id,
      status: s.graded ? "graded" : "in_progress",
      questions: questionsFile.questions as PublicQuestion[],
      saved_answers: { ...s.answers },
    };
  }

  async submitAnswer(sessionId: string, questionId: string, answer: AnswerPayload, idempotencyKey: string) {
    await this.network();
    const s = this.mem;
    if (!s || s.session_id !== sessionId) throw new Error("Sesi tidak valid");
    if (s.graded) throw new Error("Ujian sudah difinalisasi");
    if (!questionsFile.questions.some((q) => q.id === questionId)) throw new Error("Soal bukan bagian paket");
    if (!s.seenKeys.includes(idempotencyKey)) {
      s.answers[questionId] = answer;
      s.seenKeys.push(idempotencyKey);
      save(s);
    }
    return { saved: true as const };
  }

  async finalize(sessionId: string): Promise<ExamResult> {
    await this.network();
    const s = this.mem;
    if (!s || s.session_id !== sessionId) throw new Error("Sesi tidak valid");
    if (s.graded) return s.graded;
    const keyed: KeyedQuestion[] = questionsFile.questions.map((q) => {
      const k = (answerKey.keys as Record<string, { correct: string; weight: number }>)[q.id];
      return { id: q.id, subject: q.subject as KeyedQuestion["subject"], correct: k.correct, weight: k.weight };
    });
    s.graded = scoreExam(keyed, s.answers);
    save(s);
    return s.graded;
  }

  /** Khusus dev: mulai ulang dari awal. */
  reset() {
    this.mem = null;
    try {
      localStorage.removeItem(STORAGE);
      localStorage.removeItem("sq-dev-progress");
    } catch {
      /* abaikan */
    }
  }
}

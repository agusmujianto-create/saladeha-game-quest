import devKeys from "../content/dev-keys/dev-keys.json";
import { PACKAGES, PRIVATE_KEYS } from "../content/dev-packages";
import { scoreExam, type KeyedQuestion } from "./scoring";
import type { AnswerPayload, ExamAdapter, ExamResult, ExamSession, PublicQuestion } from "./types";

/**
 * Adapter DEV: meniru kontrak RPC Supabase (start / submit / finalize)
 * agar game bisa dikembangkan tanpa backend. Kunci jawaban hanya
 * dipakai di finalize(), tidak pernah dikembalikan ke UI.
 *
 * Satu sesi per paket. Urutan opsi soal mengurutkan diacak sekali per
 * sesi (di produksi: dilakukan dan disimpan oleh server).
 * Simulasi jaringan: latensi acak dan kegagalan sesekali.
 */

const PREFIX = "sq-dev-session:";

interface Stored {
  session_id: string;
  package_id: string;
  questions: PublicQuestion[];
  answers: Record<string, AnswerPayload>;
  seenKeys: string[];
  graded?: ExamResult;
}

function load(packageId: string): Stored | null {
  try {
    const raw = localStorage.getItem(PREFIX + packageId);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

function save(s: Stored) {
  try {
    localStorage.setItem(PREFIX + s.package_id, JSON.stringify(s));
  } catch {
    /* mode privat: sesi tetap jalan di memori */
  }
}

/** Acak deterministik dari teks (seed = id sesi + id soal). */
function shuffled<T>(items: T[], seedText: string): T[] {
  let seed = 0;
  for (const ch of seedText) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // Jangan pernah menyajikan urutan yang sudah benar.
  if (a.every((x, i) => x === items[i]) && a.length > 1) a.push(a.shift()!);
  return a;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const KEYS = { ...(devKeys.keys as Record<string, { correct: string | string[] }>), ...PRIVATE_KEYS };

export class LocalDevExamAdapter implements ExamAdapter {
  private mem = new Map<string, Stored>();
  constructor(private opts: { failRate?: number } = {}) {}

  private async network() {
    await wait(150 + Math.random() * 350);
    if (Math.random() < (this.opts.failRate ?? 0)) throw new Error("Jaringan terputus (simulasi)");
  }

  private bySession(sessionId: string): Stored {
    for (const s of this.mem.values()) if (s.session_id === sessionId) return s;
    throw new Error("Sesi tidak valid");
  }

  async start(packageId: string): Promise<ExamSession> {
    await this.network();
    const pkg = PACKAGES.find((p) => p.package_id === packageId);
    if (!pkg) throw new Error("Paket tidak ditemukan");
    let s = this.mem.get(packageId) ?? load(packageId);
    if (!s) {
      const session_id = crypto.randomUUID();
      const questions = pkg.questions.map((q) => (q.question_type === "ordering" ? { ...q, options: shuffled(q.options, session_id + q.id) } : q));
      s = { session_id, package_id: packageId, questions, answers: {}, seenKeys: [] };
    }
    this.mem.set(packageId, s);
    save(s);
    return { session_id: s.session_id, package_id: packageId, status: s.graded ? "graded" : "in_progress", questions: s.questions, saved_answers: { ...s.answers } };
  }

  async submitAnswer(sessionId: string, questionId: string, answer: AnswerPayload, idempotencyKey: string) {
    await this.network();
    const s = this.bySession(sessionId);
    if (s.graded) throw new Error("Ujian sudah difinalisasi");
    if (!s.questions.some((q) => q.id === questionId)) throw new Error("Soal bukan bagian paket");
    if (s.answers[questionId] && !s.seenKeys.includes(idempotencyKey)) throw new Error("Jawaban sudah terkunci");
    if (!s.seenKeys.includes(idempotencyKey)) {
      s.answers[questionId] = answer;
      s.seenKeys.push(idempotencyKey);
      save(s);
    }
    return { saved: true as const };
  }

  async finalize(sessionId: string): Promise<ExamResult> {
    await this.network();
    const s = this.bySession(sessionId);
    if (s.graded) return s.graded;
    const pkg = PACKAGES.find((p) => p.package_id === s.package_id)!;
    const keyed: KeyedQuestion[] = s.questions.map((q) => ({ id: q.id, level: q.level, question_type: q.question_type, correct: KEYS[q.id].correct }));
    s.graded = scoreExam(keyed, s.answers, pkg.scoring_config);
    save(s);
    return s.graded;
  }

  /** Khusus dev: hapus semua sesi & progres. */
  reset() {
    this.mem.clear();
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) || k.startsWith("sq-dev-progress")) localStorage.removeItem(k);
    } catch {
      /* abaikan */
    }
  }
}

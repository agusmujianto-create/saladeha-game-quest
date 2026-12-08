import type { PackageDef } from "../content/catalog";
import { isCorrect, scoreExam, type KeyedQuestion } from "./scoring";
import type { AnswerPayload, ExamAdapter, ExamResult, ExamSession, PublicQuestion } from "./types";

/**
 * Mode LATIHAN (lapis luar, tanpa login). Soal latihan disusun dari kisi-kisi UAS
 * (bukan soal UAS asli), jadi kunci & pembahasannya memang boleh ada di browser:
 * siswa langsung tahu benar/salah setelah menjawab. Nilai hanya disimpan di perangkat.
 */

interface PracticeQuestion extends PublicQuestion {
  correct: string | string[];
  explain: string;
}
type PracticePackage = Omit<PackageDef, "questions"> & { questions: PracticeQuestion[] };

const files = import.meta.glob<PracticePackage>("../content/practice/*.json", { eager: true, import: "default" });
const ALL = Object.values(files).sort((a, b) => a.grade - b.grade || a.subject_label.localeCompare(b.subject_label));

/** Paket latihan tanpa kunci/pembahasan (yang dipakai tampilan & mesin game). */
export const PRACTICE_PACKAGES: PackageDef[] = ALL.map((p) => ({
  ...p,
  questions: p.questions.map((q) => {
    const pub: PublicQuestion & Partial<PracticeQuestion> = { ...q };
    delete pub.correct;
    delete pub.explain;
    return pub;
  }),
}));

const KEY = (id: string) => `sq-latihan:${id}`;

interface Stored {
  session_id: string;
  package_id: string;
  answers: Record<string, AnswerPayload>;
  graded?: ExamResult;
}

export interface Feedback {
  correct: boolean;
  answerLabel: string;
  explain: string;
}

export class PracticeAdapter implements ExamAdapter {
  private mem = new Map<string, Stored>();

  private pkg(id: string) {
    const p = ALL.find((x) => x.package_id === id);
    if (!p) throw new Error("Latihan tidak ditemukan");
    return p;
  }

  private load(id: string): Stored {
    let s = this.mem.get(id);
    if (!s) {
      try {
        const raw = localStorage.getItem(KEY(id));
        s = raw ? (JSON.parse(raw) as Stored) : undefined;
      } catch {
        s = undefined;
      }
    }
    s ??= { session_id: `lat-${id}-${Date.now()}`, package_id: id, answers: {} };
    this.mem.set(id, s);
    return s;
  }

  private save(s: Stored) {
    try {
      localStorage.setItem(KEY(s.package_id), JSON.stringify(s));
    } catch {
      /* mode privat */
    }
  }

  private bySession(sessionId: string) {
    for (const s of this.mem.values()) if (s.session_id === sessionId) return s;
    throw new Error("Sesi latihan tidak ditemukan");
  }

  isGraded(packageId: string) {
    return !!this.load(packageId).graded;
  }

  /** Mulai ulang latihan dari awal. */
  reset(packageId: string) {
    this.mem.delete(packageId);
    try {
      localStorage.removeItem(KEY(packageId));
    } catch {
      /* abaikan */
    }
  }

  async start(packageId: string): Promise<ExamSession> {
    const s = this.load(packageId);
    this.save(s);
    const p = PRACTICE_PACKAGES.find((x) => x.package_id === packageId)!;
    return { session_id: s.session_id, package_id: packageId, status: s.graded ? "graded" : "in_progress", questions: p.questions, saved_answers: { ...s.answers } };
  }

  async submitAnswer(sessionId: string, questionId: string, answer: AnswerPayload) {
    const s = this.bySession(sessionId);
    if (!s.answers[questionId]) {
      s.answers[questionId] = answer;
      this.save(s);
    }
    return { saved: true as const };
  }

  /** Umpan balik langsung (khusus latihan). */
  check(packageId: string, questionId: string, answer: AnswerPayload): Feedback {
    const q = this.pkg(packageId).questions.find((x) => x.id === questionId)!;
    const ok = isCorrect({ id: q.id, level: q.level, question_type: q.question_type, correct: q.correct }, answer);
    // Soal logika bergambar: tanpa teks jawaban/pembahasan (umpan balik berupa gambar + suara).
    if (q.question_type === "puzzle") return { correct: ok, answerLabel: "", explain: "" };
    return { correct: ok, answerLabel: q.options.find((o) => o.value === q.correct)?.label ?? String(q.correct), explain: q.explain };
  }

  async finalize(sessionId: string): Promise<ExamResult> {
    const s = this.bySession(sessionId);
    if (s.graded) return s.graded;
    const p = this.pkg(s.package_id);
    const keyed: KeyedQuestion[] = p.questions.map((q) => ({ id: q.id, level: q.level, question_type: q.question_type, correct: q.correct }));
    s.graded = scoreExam(keyed, s.answers, p.scoring_config);
    this.save(s);
    return s.graded;
  }
}

export const practice = new PracticeAdapter();

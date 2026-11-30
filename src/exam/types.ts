export type QuestionType = "single_choice" | "true_false" | "image_choice";
export type Subject = "diniyah" | "science";

export interface QuestionOption {
  value: string;
  label: string;
  /** Kunci gambar (image_choice), dirender dari manifest aset. */
  image?: string;
}

/** Soal yang boleh sampai ke browser: TANPA kunci jawaban. */
export interface PublicQuestion {
  id: string;
  /** Quest tempat soal ini muncul (exam_package_questions.quest_id). */
  quest_id: string;
  subject: Subject;
  competency: string;
  question_type: QuestionType;
  question_text: string;
  /** Teks untuk dibacakan (kelas bawah). */
  audio_text?: string;
  options: QuestionOption[];
}

export interface AnswerPayload {
  selected: string;
}

export interface ExamSession {
  session_id: string;
  status: "in_progress" | "graded";
  questions: PublicQuestion[];
  /** Jawaban yang sudah dikonfirmasi tersimpan (untuk pemulihan sesi). */
  saved_answers: Record<string, AnswerPayload>;
}

export interface SubjectBreakdown {
  subject: Subject;
  earned: number;
  max: number;
  percent: number;
}

export interface ExamResult {
  status: "graded";
  score: number;
  breakdown: SubjectBreakdown[];
  answered: number;
  total: number;
}

/**
 * Port ujian. Game hanya bicara ke interface ini.
 * Dev: LocalDevExamAdapter. Produksi: SupabaseExamAdapter (RPC start/submit/finalize).
 */
export interface ExamAdapter {
  start(packageId: string): Promise<ExamSession>;
  submitAnswer(sessionId: string, questionId: string, answer: AnswerPayload, idempotencyKey: string): Promise<{ saved: true }>;
  finalize(sessionId: string): Promise<ExamResult>;
}

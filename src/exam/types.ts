export type QuestionType = "single_choice" | "multiple_choice" | "true_false" | "ordering" | "image_choice" | "puzzle";
export type Level = "mudah" | "menengah" | "hots";
export const LEVELS: Level[] = ["mudah", "menengah", "hots"];

export interface QuestionOption {
  value: string;
  label: string;
  /** Kunci gambar (image_choice), dirender dari manifest aset. */
  image?: string;
}

/** Bacaan / data pendukung soal (terutama HOTS). */
export interface Stimulus {
  title?: string;
  text?: string;
  image?: string;
  /** Baris pertama = judul kolom. */
  table?: string[][];
}

/**
 * Permainan logika bergambar untuk anak yang belum bisa membaca (ABK). Semua isi berupa emoji/gambar;
 * petunjuk dibacakan suara. Tanpa kunci: jawaban dikirim sebagai daftar indeks (lihat PuzzlePanel).
 */
export type PuzzleDef =
  | { kind: "match"; say: string; left: string[]; right: string[] }
  | { kind: "order"; say: string; items: string[] }
  | { kind: "pattern"; say: string; sequence: string[]; choices: string[] }
  | { kind: "group"; say: string; items: string[]; baskets: [string, string] };

/** Soal yang boleh sampai ke browser: TANPA kunci jawaban. */
export interface PublicQuestion {
  id: string;
  level: Level;
  competency: string;
  question_type: QuestionType;
  question_text: string;
  stimulus?: Stimulus;
  options: QuestionOption[];
  /** Hanya untuk question_type "puzzle". */
  puzzle?: PuzzleDef;
}

/** single/true_false/image: satu nilai. multiple_choice: himpunan. ordering: urutan. */
export interface AnswerPayload {
  selected: string | string[];
}

export interface ExamSession {
  session_id: string;
  package_id: string;
  status: "in_progress" | "graded";
  /** Urutan soal (dan urutan opsi untuk soal mengurutkan) sudah ditetapkan server. */
  questions: PublicQuestion[];
  /** Jawaban yang sudah dikonfirmasi tersimpan (untuk pemulihan sesi). */
  saved_answers: Record<string, AnswerPayload>;
  /** Batas waktu ruang ujian (ISO). Saat lewat, jawaban dikumpulkan otomatis. Tidak ada di mode dev/latihan. */
  closes_at?: string;
}

export interface LevelBreakdown {
  level: Level;
  correct: number;
  total: number;
  percent: number;
  weight: number;
}

export interface ExamResult {
  status: "graded";
  /** Nilai akademik 0–100 berbobot per level. */
  score: number;
  breakdown: LevelBreakdown[];
  answered: number;
  total: number;
  /** Komponen Proses & Akurasi belum diukur → bobotnya dikeluarkan dan bobot lain dinormalisasi. */
  process_measured: boolean;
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

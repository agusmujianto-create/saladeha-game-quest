import type { PackageDef } from "../content/catalog";
import type { AnswerPayload, ExamAdapter, ExamResult, ExamSession, PublicQuestion } from "./types";
import type { QuestState } from "../state/quest";

/**
 * Adapter produksi: memanggil fungsi RPC Supabase salamdeha.org
 * (migration supabase/migrations/20261201_quest_001_schema.sql) dengan anon key.
 * Siswa SD tidak punya akun; identitas sesi = token yang diterbitkan quest_join.
 * Kunci jawaban tidak pernah sampai ke browser; nilai dihitung di quest_finalize.
 */

export class QuestError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** true = jangan dicoba ulang (mis. jawaban sudah terkunci, ruang ditutup). */
    readonly permanent: boolean,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  QUEST_ROOM_CLOSED: "Kode ruang tidak ditemukan atau ujian sudah ditutup. Tanyakan kode ke guru.",
  QUEST_NOT_IN_CLASS: "Nama ini tidak terdaftar di kelas untuk ruang ujian ini.",
  QUEST_PIN_WRONG: "PIN salah. Coba lagi dengan teliti.",
  QUEST_PIN_LOCKED: "PIN salah 5 kali. Tunggu 10 menit atau minta bantuan guru.",
  QUEST_SESSION_INVALID: "Sesi tidak ditemukan. Masuk lagi dengan kode ruang dan PIN.",
  QUEST_SESSION_INVALIDATED: "Sesi ujian ini dibatalkan guru.",
  QUEST_ALREADY_SUBMITTED: "Jawaban sudah dikumpulkan.",
  QUEST_ANSWER_LOCKED: "Jawaban soal ini sudah tersimpan sebelumnya.",
  QUEST_QUESTION_NOT_IN_PACKAGE: "Soal bukan bagian dari paket ujian ini.",
  QUEST_CLASS_CODE_INVALID: "Kode kelas tidak dikenal. Periksa lagi kode di kartumu.",
  QUEST_NO_PIN: "Kamu belum punya PIN. Minta guru membuatkan PIN.",
  QUEST_LOGIN_INVALID: "Waktu masuk sudah habis. Silakan masuk lagi.",
  QUEST_FORBIDDEN: "Akun ini tidak punya akses admin.",
  HTTP_404: "Fitur ini belum aktif di server. Hubungi admin sekolah.",
};
const PERMANENT = new Set(["QUEST_ROOM_CLOSED", "QUEST_NOT_IN_CLASS", "QUEST_PIN_WRONG", "QUEST_PIN_LOCKED", "QUEST_SESSION_INVALID", "QUEST_SESSION_INVALIDATED", "QUEST_ALREADY_SUBMITTED", "QUEST_ANSWER_LOCKED", "QUEST_QUESTION_NOT_IN_PACKAGE", "QUEST_CLASS_CODE_INVALID", "QUEST_NO_PIN", "QUEST_LOGIN_INVALID", "QUEST_FORBIDDEN"]);

export interface RoomInfo {
  room_id: string;
  require_pin: boolean;
  closes_at: string;
  class_name: string;
  package: { id: string; title: string; grade: number; subject_label: string };
  students: Array<{ id: string; name: string }>;
}

interface JoinPayload {
  session_id: string;
  token: string;
  status: "in_progress" | "graded";
  package: Omit<PackageDef, "questions">;
  student: { id: string; name: string };
  questions: PublicQuestion[];
  saved_answers: Record<string, AnswerPayload>;
  progress: Record<string, QuestState>;
  result: ExamResult | null;
  closes_at: string;
}

export interface JoinedExam {
  pkg: PackageDef;
  session: ExamSession;
  student: { id: string; name: string };
  progress: Record<string, QuestState>;
  result: ExamResult | null;
}

const TOKEN_KEY = "sq-token";
const STUDENT_KEY = "sq-student";

export interface ClassInfo {
  class_id: string;
  class_name: string;
  students: Array<{ id: string; name: string }>;
}

export interface StudentHome {
  student: { id: string; name: string };
  class_name: string | null;
  exams: Array<{ room_id: string; package_id: string; title: string; grade: number; subject_label: string; closes_at: string; session_status: string | null }>;
}

export class SupabaseExamAdapter implements ExamAdapter {
  private token: string | null = null;
  private joined: JoinedExam | null = null;

  constructor(
    private url: string,
    private anonKey: string,
  ) {}

  private async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.url}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: { apikey: this.anonKey, Authorization: `Bearer ${this.anonKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(args),
      });
    } catch {
      throw new QuestError("NETWORK", "Koneksi internet terputus. Mencoba lagi…", false);
    }
    if (res.ok) return (await res.json()) as T;
    let code = `HTTP_${res.status}`;
    try {
      const body = (await res.json()) as { message?: string };
      const m = body.message?.match(/QUEST_[A-Z_]+/);
      if (m) code = m[0];
    } catch {
      /* respons bukan JSON */
    }
    throw new QuestError(code, MESSAGES[code] ?? "Server sedang bermasalah. Mencoba lagi…", PERMANENT.has(code));
  }

  // ---------- akun siswa (kode kelas + nama + PIN) ----------

  classLookup(code: string) {
    return this.rpc<ClassInfo>("quest_class_lookup", { p_code: code });
  }

  async studentLogin(code: string, studentId: string, pin: string) {
    const r = await this.rpc<{ token: string; student: { id: string; name: string }; class_name: string }>("quest_student_login", {
      p_code: code,
      p_student_id: studentId,
      p_pin: pin,
    });
    try {
      localStorage.setItem(STUDENT_KEY, r.token);
    } catch {
      /* mode privat */
    }
    return r;
  }

  private studentToken() {
    try {
      return localStorage.getItem(STUDENT_KEY);
    } catch {
      return null;
    }
  }

  isStudentLoggedIn() {
    return !!this.studentToken();
  }

  async studentHome(): Promise<StudentHome> {
    try {
      return await this.rpc<StudentHome>("quest_student_home", { p_token: this.studentToken() });
    } catch (e) {
      if (e instanceof QuestError && e.code === "QUEST_LOGIN_INVALID") this.studentLogout();
      throw e;
    }
  }

  async joinRoom(roomId: string) {
    return this.accept(await this.rpc<JoinPayload>("quest_join_room", { p_token: this.studentToken(), p_room_id: roomId }));
  }

  studentLogout() {
    const t = this.studentToken();
    if (t) void this.rpc("quest_student_logout", { p_token: t }).catch(() => undefined);
    this.forget();
    try {
      localStorage.removeItem(STUDENT_KEY);
    } catch {
      /* abaikan */
    }
  }

  // ---------- ruang ujian dengan kode (jalur lama, tetap didukung) ----------

  lookupRoom(code: string) {
    return this.rpc<RoomInfo>("quest_room_lookup", { p_code: code });
  }

  private accept(p: JoinPayload): JoinedExam {
    this.token = p.token;
    try {
      localStorage.setItem(TOKEN_KEY, p.token);
    } catch {
      /* mode privat */
    }
    const pkg = { ...p.package, questions: p.questions } as PackageDef;
    this.joined = {
      pkg,
      session: { session_id: p.session_id, package_id: pkg.package_id, status: p.status, questions: p.questions, saved_answers: p.saved_answers ?? {}, closes_at: p.closes_at },
      student: p.student,
      progress: p.progress ?? {},
      result: p.result,
    };
    return this.joined;
  }

  async join(code: string, studentId: string, pin: string | null) {
    return this.accept(await this.rpc<JoinPayload>("quest_join", { p_code: code, p_student_id: studentId, p_pin: pin }));
  }

  /** Lanjutkan sesi tersimpan di perangkat ini (tanpa PIN), atau null bila tidak ada/tidak berlaku. */
  async resume(): Promise<JoinedExam | null> {
    let token: string | null = null;
    try {
      token = localStorage.getItem(TOKEN_KEY);
    } catch {
      /* abaikan */
    }
    if (!token) return null;
    try {
      return this.accept(await this.rpc<JoinPayload>("quest_resume", { p_token: token }));
    } catch (e) {
      if (e instanceof QuestError && e.permanent) this.forget();
      throw e;
    }
  }

  hasStoredSession() {
    try {
      return !!localStorage.getItem(TOKEN_KEY);
    } catch {
      return false;
    }
  }

  forget() {
    this.token = null;
    this.joined = null;
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* abaikan */
    }
  }

  // ---------- ExamAdapter ----------

  async start(): Promise<ExamSession> {
    if (!this.joined) throw new QuestError("QUEST_SESSION_INVALID", MESSAGES.QUEST_SESSION_INVALID, true);
    return this.joined.session;
  }

  async submitAnswer(_sessionId: string, questionId: string, answer: AnswerPayload, idempotencyKey: string) {
    try {
      await this.rpc("quest_submit_answer", { p_token: this.token, p_question_id: questionId, p_answer: answer, p_idempotency_key: idempotencyKey });
    } catch (e) {
      // Jawaban sudah tersimpan dari percobaan sebelumnya (mis. token diperbarui) = sukses.
      if (e instanceof QuestError && e.code === "QUEST_ANSWER_LOCKED") return { saved: true as const };
      throw e;
    }
    return { saved: true as const };
  }

  finalize(): Promise<ExamResult> {
    return this.rpc<ExamResult>("quest_finalize", { p_token: this.token });
  }

  /** Batas waktu terbaru dari server (guru bisa menambah waktu atau menutup ujian lebih awal). */
  async deadline(): Promise<{ closes_at: string; status: string }> {
    const p = await this.rpc<JoinPayload>("quest_resume", { p_token: this.token });
    return { closes_at: p.closes_at, status: p.status };
  }

  saveProgress(progress: Record<string, QuestState>) {
    return this.rpc("quest_save_progress", { p_token: this.token, p_progress: progress });
  }
}

/**
 * Klien superadmin: login dengan akun salamdeha.org (Supabase Auth, email + kata sandi)
 * lalu memanggil fungsi quest_* yang memeriksa peran di server: admin mengelola akun siswa & ujian semua
 * kelas, guru hanya membuka/menutup/menambah waktu ujian kelas yang ia ampu.
 * Kata sandi tidak pernah disimpan; hanya access token sesi di sessionStorage (hilang saat tab ditutup).
 */

const TOKEN_KEY = "sq-admin";

export interface AdminClassRow {
  id: string;
  name: string;
  level: number | null;
  code: string | null;
  students: number;
  with_pin: number;
}

export interface AdminClassDetail {
  id: string;
  name: string;
  code: string | null;
  students: Array<{ id: string; name: string; has_pin: boolean; pin_updated_at: string | null; locked: boolean }>;
}

export interface AdminPackage {
  id: string;
  title: string;
  subject_label: string;
  grade: number;
}

export interface AdminRoom {
  id: string;
  code: string;
  package_id: string;
  status: "open" | "closed";
  opens_at: string;
  closes_at: string;
  created_at: string;
  started: number;
  finished: number;
  avg: number | null;
  /** "remedial" = ruang remidi (hanya peserta pilihan guru). Kosong bila SQL 006 belum dijalankan. */
  kind?: "regular" | "remedial";
  kkm?: number | null;
  /** Jumlah peserta remidi. */
  invited?: number;
}

export interface RemedialCandidate {
  id: string;
  name: string;
  /** Nilai ujian asli terbaik di kelas ini; null = belum mengerjakan. */
  score: number | null;
  below: boolean;
  rem_status: "in_progress" | "graded" | null;
  rem_score: number | null;
}

export class AdminError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class AdminApi {
  constructor(
    private url: string,
    private anonKey: string,
  ) {}

  private get token() {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  isSignedIn() {
    return !!this.token;
  }

  async signIn(email: string, password: string): Promise<string> {
    const res = await fetch(`${this.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: this.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }).catch(() => null);
    if (!res) throw new AdminError("NETWORK", "Tidak bisa terhubung ke server. Periksa internet.");
    if (!res.ok) throw new AdminError("AUTH", "Email atau kata sandi salah.");
    const body = (await res.json()) as { access_token: string; user?: { email?: string } };
    try {
      sessionStorage.setItem(TOKEN_KEY, body.access_token);
    } catch {
      /* mode privat */
    }
    return body.user?.email ?? email;
  }

  signOut() {
    const t = this.token;
    if (t) void fetch(`${this.url}/auth/v1/logout`, { method: "POST", headers: { apikey: this.anonKey, Authorization: `Bearer ${t}` } }).catch(() => undefined);
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* abaikan */
    }
  }

  private async rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const res = await fetch(`${this.url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: this.anonKey, Authorization: `Bearer ${this.token ?? this.anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    }).catch(() => null);
    if (!res) throw new AdminError("NETWORK", "Tidak bisa terhubung ke server. Periksa internet.");
    if (res.ok) {
      const text = await res.text(); // fungsi void → 204 tanpa isi
      return (text ? JSON.parse(text) : null) as T;
    }
    let msg = "";
    try {
      msg = ((await res.json()) as { message?: string }).message ?? "";
    } catch {
      /* bukan JSON */
    }
    if (res.status === 401 && /JWT|expired/i.test(msg)) {
      this.signOut();
      throw new AdminError("EXPIRED", "Sesi login habis. Silakan masuk lagi.");
    }
    if (msg.includes("QUEST_FORBIDDEN") || res.status === 401 || res.status === 403) throw new AdminError("FORBIDDEN", "Akun ini tidak punya akses. Gunakan akun guru kelas ini atau admin salamdeha.org.");
    throw new AdminError("SERVER", `Server menolak permintaan (${msg || res.status}).`);
  }

  private async rest<T>(path: string): Promise<T> {
    const res = await fetch(`${this.url}/rest/v1/${path}`, {
      headers: { apikey: this.anonKey, Authorization: `Bearer ${this.token ?? this.anonKey}` },
    }).catch(() => null);
    if (!res) throw new AdminError("NETWORK", "Tidak bisa terhubung ke server. Periksa internet.");
    if (res.status === 401) {
      this.signOut();
      throw new AdminError("EXPIRED", "Sesi login habis. Silakan masuk lagi.");
    }
    if (!res.ok) throw new AdminError("SERVER", `Server menolak permintaan (${res.status}).`);
    return (await res.json()) as T;
  }

  /** Paket ujian yang sudah terbit untuk satu jenjang kelas. */
  packagesForGrade(grade: number) {
    return this.rest<AdminPackage[]>(`quest_packages?grade=eq.${grade}&status=eq.published&select=id,title,subject_label,grade&order=subject_label`);
  }

  /** Ruang ujian kelas ini (terbaru dulu) + ringkasan sesi siswanya. */
  async rooms(classId: string): Promise<AdminRoom[]> {
    // Kumpulkan jawaban siswa yang waktunya habis tapi belum menekan "Kumpulkan" (SQL 005; diabaikan bila belum ada).
    await this.rpc<number>("quest_collect_expired").catch(() => undefined);
    const base = `quest_rooms?class_id=eq.${classId}&order=created_at.desc&limit=30&select=`;
    type RoomRow = Omit<AdminRoom, "started" | "finished" | "avg" | "invited">;
    // Kolom kind/kkm baru ada setelah SQL 006; tanpa itu jatuh ke pilihan kolom lama.
    const rooms = await this.rest<RoomRow[]>(`${base}id,code,package_id,status,opens_at,closes_at,created_at,kind,kkm`).catch(() =>
      this.rest<RoomRow[]>(`${base}id,code,package_id,status,opens_at,closes_at,created_at`),
    );
    if (!rooms.length) return [];
    const invited = rooms.some((r) => r.kind === "remedial")
      ? await this.rpc<Record<string, number>>("quest_room_invited_counts", { p_class_id: classId }).catch(() => ({}) as Record<string, number>)
      : {};
    const ses = await this.rest<Array<{ room_id: string; status: string; score: number | null }>>(
      `quest_sessions?room_id=in.(${rooms.map((r) => r.id).join(",")})&select=room_id,status,score`,
    );
    return rooms.map((r) => {
      const mine = ses.filter((s) => s.room_id === r.id && s.status !== "invalidated");
      const done = mine.filter((s) => s.status === "graded" && s.score !== null);
      return {
        ...r,
        invited: invited[r.id],
        started: mine.length,
        finished: done.length,
        avg: done.length ? Math.round((done.reduce((a, s) => a + Number(s.score), 0) / done.length) * 10) / 10 : null,
      };
    });
  }

  openRoom(packageId: string, classId: string, minutes: number) {
    return this.rpc<{ room_id: string; code: string; closes_at: string }>("quest_open_room", {
      p_package_id: packageId,
      p_class_id: classId,
      p_minutes: minutes,
      p_require_pin: true,
    });
  }
  /** Siswa kelas + nilai ujian asli + status remidi (SQL 006). */
  remedialCandidates(classId: string, packageId: string, kkm: number) {
    return this.rpc<RemedialCandidate[]>("quest_remedial_candidates", { p_class_id: classId, p_package_id: packageId, p_kkm: kkm });
  }
  async openRemedial(packageId: string, classId: string, minutes: number, kkm: number, studentIds: string[]) {
    try {
      return await this.rpc<{ room_id: string; code: string; closes_at: string; invited: number }>("quest_open_remedial", {
        p_package_id: packageId,
        p_class_id: classId,
        p_minutes: minutes,
        p_kkm: kkm,
        p_student_ids: studentIds,
      });
    } catch (e) {
      if (e instanceof AdminError && /quest_open_remedial|PGRST202|404/.test(e.message)) {
        throw new AdminError("MISSING", "Fitur remidi belum aktif: jalankan file SQL 20261209_quest_006_remidi.sql di Supabase.");
      }
      if (e instanceof AdminError && e.message.includes("QUEST_REMEDIAL_ALREADY_OPEN")) {
        throw new AdminError("SERVER", "Remidi mapel ini untuk kelas ini sedang dibuka. Tutup dulu bila ingin membuka ulang.");
      }
      throw e;
    }
  }
  closeRoom(roomId: string) {
    return this.rpc<null>("quest_close_room", { p_room_id: roomId });
  }
  async extendRoom(roomId: string, minutes: number) {
    try {
      return await this.rpc<{ closes_at: string }>("quest_extend_room", { p_room_id: roomId, p_minutes: minutes });
    } catch (e) {
      if (e instanceof AdminError && /quest_extend_room|PGRST202|404/.test(e.message)) {
        throw new AdminError("MISSING", "Fitur tambah waktu belum aktif: jalankan file SQL 20261205_quest_004_guru_buka_ujian.sql di Supabase.");
      }
      throw e;
    }
  }

  /** Kelas yang boleh dikelola (admin: semua; guru: kelas ampuannya). */
  async classes(): Promise<{ canManageAccounts: boolean; classes: AdminClassRow[] }> {
    try {
      const r = await this.rpc<{ can_manage_accounts: boolean; classes: AdminClassRow[] }>("quest_staff_classes");
      return { canManageAccounts: r.can_manage_accounts, classes: r.classes };
    } catch (e) {
      // SQL 004 belum dijalankan → pakai fungsi lama (khusus admin).
      if (e instanceof AdminError && /quest_staff_classes|PGRST202/.test(e.message)) {
        return { canManageAccounts: true, classes: await this.rpc<AdminClassRow[]>("quest_admin_classes") };
      }
      throw e;
    }
  }
  classDetail(classId: string) {
    return this.rpc<AdminClassDetail>("quest_admin_class", { p_class_id: classId });
  }
  setClassCode(classId: string) {
    return this.rpc<string>("quest_admin_set_class_code", { p_class_id: classId });
  }
  resetPin(studentId: string) {
    return this.rpc<string>("quest_admin_reset_pin", { p_student_id: studentId });
  }
  createPins(classId: string, onlyMissing: boolean) {
    return this.rpc<Array<{ student_id: string; name: string; pin: string }>>("quest_admin_create_pins", { p_class_id: classId, p_only_missing: onlyMissing });
  }
}

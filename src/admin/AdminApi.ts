/**
 * Klien superadmin: login dengan akun salamdeha.org (Supabase Auth, email + kata sandi)
 * lalu memanggil fungsi quest_admin_* yang memeriksa peran super_admin/admin di server.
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
    if (res.ok) return (await res.json()) as T;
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
    if (msg.includes("QUEST_FORBIDDEN") || res.status === 401 || res.status === 403) throw new AdminError("FORBIDDEN", "Akun ini bukan super admin / admin.");
    throw new AdminError("SERVER", `Server menolak permintaan (${msg || res.status}).`);
  }

  classes() {
    return this.rpc<AdminClassRow[]>("quest_admin_classes");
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

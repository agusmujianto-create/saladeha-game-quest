import { useCallback, useEffect, useState } from "react";
import { AdminApi, AdminError, type AdminClassDetail, type AdminClassRow } from "./AdminApi";

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const api = import.meta.env.VITE_QUEST_MODE === "supabase" && URL_ && KEY ? new AdminApi(URL_, KEY) : null;
const GAME_URL = "game.salamdeha.org";

const msg = (e: unknown) => (e instanceof AdminError || e instanceof Error ? e.message : "Terjadi kesalahan.");

/** Halaman superadmin (/admin): akun siswa = kode kelas + PIN, dan cetak kartu login. */
export default function AdminApp() {
  const [signedIn, setSignedIn] = useState(() => api?.isSignedIn() ?? false);

  if (!api) {
    return (
      <div className="admin">
        <div className="admin-card">
          <h1>Admin Salamdeha Quest</h1>
          <p>Halaman ini hanya bekerja bila game terhubung ke server Salamdeha (mode Supabase).</p>
        </div>
      </div>
    );
  }
  return signedIn ? <Panel api={api} onSignOut={() => setSignedIn(false)} /> : <Login api={api} onSignedIn={() => setSignedIn(true)} />;
}

function Login({ api, onSignedIn }: { api: AdminApi; onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.signIn(email.trim(), password);
      setPassword("");
      onSignedIn();
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin">
      <form className="admin-card admin-login" onSubmit={submit}>
        <h1>Admin Salamdeha Quest</h1>
        <p>Masuk dengan akun super admin salamdeha.org.</p>
        <label>
          Email
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Kata sandi
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="admin-err">{error}</p>}
        <button className="admin-btn primary" disabled={busy}>
          {busy ? "Memeriksa…" : "Masuk"}
        </button>
      </form>
    </div>
  );
}

function Panel({ api, onSignOut }: { api: AdminApi; onSignOut: () => void }) {
  const [classes, setClasses] = useState<AdminClassRow[] | null>(null);
  const [detail, setDetail] = useState<AdminClassDetail | null>(null);
  const [fresh, setFresh] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback(
    (e: unknown) => {
      setError(msg(e));
      if (e instanceof AdminError && (e.code === "EXPIRED" || e.code === "FORBIDDEN")) {
        api.signOut();
        window.setTimeout(onSignOut, 2500);
      }
    },
    [api, onSignOut],
  );

  const loadClasses = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setClasses(await api.classes());
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }, [api, fail]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const openClass = async (id: string) => {
    setBusy(true);
    setError(null);
    setFresh({});
    try {
      setDetail(await api.classDetail(id));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (detail) setDetail(await api.classDetail(detail.id));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const setCode = () =>
    run(async () => {
      if (detail?.code && !window.confirm(`Ganti kode kelas ${detail.code}? Kartu lama tidak bisa dipakai untuk masuk lagi (siswa yang sudah masuk tetap masuk).`)) return;
      await api.setClassCode(detail!.id);
    });

  const createMissing = () =>
    run(async () => {
      const made = await api.createPins(detail!.id, true);
      setFresh((f) => ({ ...f, ...Object.fromEntries(made.map((m) => [m.student_id, m.pin])) }));
    });

  const resetOne = (id: string, name: string, hasPin: boolean) =>
    run(async () => {
      if (hasPin && !window.confirm(`Ganti PIN ${name}? PIN lama langsung tidak berlaku.`)) return;
      const pin = await api.resetPin(id);
      setFresh((f) => ({ ...f, [id]: pin }));
    });

  const freshList = detail ? detail.students.filter((s) => fresh[s.id]) : [];

  return (
    <div className="admin">
      <header className="admin-head no-print">
        <h1>Admin Salamdeha Quest</h1>
        <button
          className="admin-btn"
          onClick={() => {
            api.signOut();
            onSignOut();
          }}
        >
          Keluar
        </button>
      </header>

      {error && <p className="admin-err no-print">{error}</p>}

      {!detail && (
        <section className="admin-card no-print">
          <h2>Akun siswa per kelas (tahun ajaran berjalan)</h2>
          <p className="admin-note">
            Siswa masuk game dengan <b>kode kelas</b> → pilih nama → <b>PIN 4 digit</b>. Soal ujian belum dipublikasikan, jadi siswa yang masuk akan
            melihat "belum ada ujian".
          </p>
          {!classes && busy && <p>Memuat…</p>}
          <div className="admin-classes">
            {classes?.map((c) => (
              <button key={c.id} className="admin-class" onClick={() => openClass(c.id)} disabled={busy}>
                <b>{c.name}</b>
                <span>{c.students} siswa aktif</span>
                <span className={c.with_pin === c.students && c.students > 0 ? "ok" : ""}>
                  PIN: {c.with_pin}/{c.students}
                </span>
                <span>{c.code ? `Kode: ${c.code}` : "Belum ada kode"}</span>
              </button>
            ))}
          </div>
          {classes && !classes.length && <p>Tidak ada kelas SD pada tahun ajaran berjalan.</p>}
        </section>
      )}

      {detail && (
        <>
          <section className="admin-card no-print">
            <button className="admin-link" onClick={() => (setDetail(null), setFresh({}), void loadClasses())}>
              ← Semua kelas
            </button>
            <h2>{detail.name}</h2>
            <div className="admin-code">
              <span>Kode kelas</span>
              <b>{detail.code ?? "—"}</b>
              <button className="admin-btn" onClick={setCode} disabled={busy}>
                {detail.code ? "Ganti kode" : "Buat kode kelas"}
              </button>
            </div>

            <div className="admin-actions">
              <button className="admin-btn primary" onClick={createMissing} disabled={busy || detail.students.every((s) => s.has_pin)}>
                Buat PIN untuk yang belum punya ({detail.students.filter((s) => !s.has_pin).length})
              </button>
              <button className="admin-btn" onClick={() => window.print()} disabled={!freshList.length || !detail.code}>
                🖨️ Cetak kartu ({freshList.length})
              </button>
            </div>
            <p className="admin-note">
              PIN hanya terlihat sekali, tepat setelah dibuat. Cetak kartunya sebelum meninggalkan halaman ini. PIN yang lupa cukup diganti.
            </p>

            <table className="admin-table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>PIN</th>
                  <th>PIN baru</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {detail.students.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.locked ? "🔒 terkunci 10 mnt" : s.has_pin ? "✔ sudah" : "— belum"}</td>
                    <td className="pin-cell">{fresh[s.id] ?? ""}</td>
                    <td>
                      <button className="admin-btn small" onClick={() => resetOne(s.id, s.name, s.has_pin)} disabled={busy}>
                        {s.has_pin ? "Ganti PIN" : "Buat PIN"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!detail.students.length && <p>Belum ada siswa aktif di kelas ini.</p>}
          </section>

          {/* Kartu login untuk dicetak (hanya PIN yang baru dibuat) */}
          <section className="print-cards">
            {freshList.map((s) => (
              <div key={s.id} className="login-card">
                <div className="lc-title">Salamdeha Quest</div>
                <div className="lc-url">{GAME_URL}</div>
                <div className="lc-name">{s.name}</div>
                <div className="lc-row">
                  <span>Kelas</span>
                  <b>{detail.name}</b>
                </div>
                <div className="lc-row">
                  <span>Kode kelas</span>
                  <b className="lc-big">{detail.code}</b>
                </div>
                <div className="lc-row">
                  <span>PIN</span>
                  <b className="lc-big">{fresh[s.id]}</b>
                </div>
                <div className="lc-note">Simpan kartu ini. Jangan beritahu PIN ke teman.</div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

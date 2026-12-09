import { useCallback, useEffect, useState } from "react";
import {
  AdminApi,
  AdminError,
  type AdminClassDetail,
  type AdminClassRow,
  type AdminPackage,
  type AdminRoom,
  type RemedialCandidate,
} from "./AdminApi";

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const api =
  import.meta.env.VITE_QUEST_MODE === "supabase" && URL_ && KEY
    ? new AdminApi(URL_, KEY)
    : null;
const GAME_URL = "game.salamdeha.org";

const msg = (e: unknown) =>
  e instanceof AdminError || e instanceof Error
    ? e.message
    : "Terjadi kesalahan.";

/** Halaman superadmin (/admin): akun siswa = kode kelas + PIN, dan cetak kartu login. */
export default function AdminApp() {
  const [signedIn, setSignedIn] = useState(() => api?.isSignedIn() ?? false);

  if (!api) {
    return (
      <div className="admin">
        <div className="admin-card">
          <h1>Admin Salamdeha Quest</h1>
          <p>
            Halaman ini hanya bekerja bila game terhubung ke server Salamdeha
            (mode Supabase).
          </p>
        </div>
      </div>
    );
  }
  return signedIn ? (
    <Panel api={api} onSignOut={() => setSignedIn(false)} />
  ) : (
    <Login api={api} onSignedIn={() => setSignedIn(true)} />
  );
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
        <p>Masuk dengan akun guru atau admin salamdeha.org.</p>
        <label>
          Email
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Kata sandi
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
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
  const [canManage, setCanManage] = useState(false);
  const [detail, setDetail] = useState<AdminClassDetail | null>(null);
  const [fresh, setFresh] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback(
    (e: unknown) => {
      setError(msg(e));
      if (
        e instanceof AdminError &&
        (e.code === "EXPIRED" || e.code === "FORBIDDEN")
      ) {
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
      const r = await api.classes();
      setCanManage(r.canManageAccounts);
      setClasses(r.classes);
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
      if (
        detail?.code &&
        !window.confirm(
          `Ganti kode kelas ${detail.code}? Kartu lama tidak bisa dipakai untuk masuk lagi (siswa yang sudah masuk tetap masuk).`,
        )
      )
        return;
      await api.setClassCode(detail!.id);
    });

  const createMissing = () =>
    run(async () => {
      const made = await api.createPins(detail!.id, true);
      setFresh((f) => ({
        ...f,
        ...Object.fromEntries(made.map((m) => [m.student_id, m.pin])),
      }));
    });

  const resetOne = (id: string, name: string, hasPin: boolean) =>
    run(async () => {
      if (
        hasPin &&
        !window.confirm(`Ganti PIN ${name}? PIN lama langsung tidak berlaku.`)
      )
        return;
      const pin = await api.resetPin(id);
      setFresh((f) => ({ ...f, [id]: pin }));
    });

  const freshList = detail ? detail.students.filter((s) => fresh[s.id]) : [];

  return (
    <div className="admin">
      <header className="admin-head no-print">
        <h1>
          {canManage ? "Admin Salamdeha Quest" : "Salamdeha Quest — Guru"}
        </h1>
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
          <h2>
            {canManage
              ? "Kelas SD (tahun ajaran berjalan)"
              : "Kelas yang Anda ampu"}
          </h2>
          <p className="admin-note">
            Siswa masuk game dengan <b>kode kelas</b> → pilih nama →{" "}
            <b>PIN 4 digit</b>. Pilih kelas untuk{" "}
            {canManage ? "membuat PIN dan " : ""}
            <b>membuka ujian</b>; siswa hanya melihat ujian yang sedang dibuka
            untuk kelasnya.
          </p>
          {!classes && busy && <p>Memuat…</p>}
          <div className="admin-classes">
            {classes?.map((c) => (
              <button
                key={c.id}
                className="admin-class"
                onClick={() => openClass(c.id)}
                disabled={busy}
              >
                <b>{c.name}</b>
                <span>{c.students} siswa aktif</span>
                <span
                  className={
                    c.with_pin === c.students && c.students > 0 ? "ok" : ""
                  }
                >
                  PIN: {c.with_pin}/{c.students}
                </span>
                <span>{c.code ? `Kode: ${c.code}` : "Belum ada kode"}</span>
              </button>
            ))}
          </div>
          {classes && !classes.length && (
            <p>
              {canManage
                ? "Tidak ada kelas SD pada tahun ajaran berjalan."
                : "Akun ini belum tercatat mengampu kelas SD. Minta admin menambahkan kelas Anda di data guru salamdeha.org."}
            </p>
          )}
        </section>
      )}

      {detail && (
        <>
          <section className="admin-card no-print">
            <button
              className="admin-link"
              onClick={() => (
                setDetail(null),
                setFresh({}),
                void loadClasses()
              )}
            >
              ← Semua kelas
            </button>
            <h2>{detail.name}</h2>
          </section>

          <ExamSection
            api={api}
            classId={detail.id}
            className={detail.name}
            grade={
              classes?.find((c) => c.id === detail.id)?.level ??
              (Number(detail.name.match(/\d+/)?.[0]) || 0)
            }
            ready={!!detail.code && detail.students.some((s) => s.has_pin)}
            onError={fail}
          />

          <section className="admin-card no-print">
            <h2>Akun siswa</h2>
            {!canManage && (
              <p className="admin-note">
                Kode kelas: <b>{detail.code ?? "belum ada"}</b>. Membuat atau
                mengganti PIN dan kode kelas dilakukan oleh admin.
              </p>
            )}
            {canManage && (
              <>
                <div className="admin-code">
                  <span>Kode kelas</span>
                  <b>{detail.code ?? "—"}</b>
                  <button
                    className="admin-btn"
                    onClick={setCode}
                    disabled={busy}
                  >
                    {detail.code ? "Ganti kode" : "Buat kode kelas"}
                  </button>
                </div>

                <div className="admin-actions">
                  <button
                    className="admin-btn primary"
                    onClick={createMissing}
                    disabled={busy || detail.students.every((s) => s.has_pin)}
                  >
                    Buat PIN untuk yang belum punya (
                    {detail.students.filter((s) => !s.has_pin).length})
                  </button>
                  <button
                    className="admin-btn"
                    onClick={() => window.print()}
                    disabled={!freshList.length || !detail.code}
                  >
                    🖨️ Cetak kartu ({freshList.length})
                  </button>
                </div>
                <p className="admin-note">
                  PIN hanya terlihat sekali, tepat setelah dibuat. Cetak
                  kartunya sebelum meninggalkan halaman ini. PIN yang lupa cukup
                  diganti.
                </p>
              </>
            )}

            <table className="admin-table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>PIN</th>
                  {canManage && <th>PIN baru</th>}
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {detail.students.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>
                      {s.locked
                        ? "🔒 terkunci 10 mnt"
                        : s.has_pin
                          ? "✔ sudah"
                          : "— belum"}
                    </td>
                    {canManage && (
                      <td className="pin-cell">{fresh[s.id] ?? ""}</td>
                    )}
                    {canManage && (
                      <td>
                        <button
                          className="admin-btn small"
                          onClick={() => resetOne(s.id, s.name, s.has_pin)}
                          disabled={busy}
                        >
                          {s.has_pin ? "Ganti PIN" : "Buat PIN"}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!detail.students.length && (
              <p>Belum ada siswa aktif di kelas ini.</p>
            )}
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
                <div className="lc-note">
                  Simpan kartu ini. Jangan beritahu PIN ke teman.
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

const DURATIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 30, label: "30 menit" },
  { minutes: 45, label: "45 menit" },
  { minutes: 60, label: "1 jam" },
  { minutes: 90, label: "1,5 jam" },
  { minutes: 120, label: "2 jam" },
  { minutes: 180, label: "3 jam" },
  { minutes: 60 * 24, label: "1 hari" },
  { minutes: 60 * 24 * 3, label: "3 hari" },
  { minutes: 60 * 24 * 7, label: "7 hari" },
];

const jam = (iso: string) => {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString(
    "id-ID",
    sameDay
      ? { hour: "2-digit", minute: "2-digit" }
      : {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        },
  );
};
const sisa = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000));
  if (m >= 60 * 24)
    return `${Math.floor(m / 1440)} hari ${Math.floor((m % 1440) / 60)} jam`;
  if (m >= 60) return `${Math.floor(m / 60)} jam ${m % 60} mnt`;
  return `${m} mnt`;
};

/** Buka ujian untuk satu kelas (pilih mapel + durasi), pantau, tambah waktu, tutup. */
function ExamSection({
  api,
  classId,
  className,
  grade,
  ready,
  onError,
}: {
  api: AdminApi;
  classId: string;
  className: string;
  grade: number;
  ready: boolean;
  onError: (e: unknown) => void;
}) {
  const [packages, setPackages] = useState<AdminPackage[] | null>(null);
  const [rooms, setRooms] = useState<AdminRoom[] | null>(null);
  const [pkg, setPkg] = useState("");
  const [minutes, setMinutes] = useState(90);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([
        api.packagesForGrade(grade),
        api.rooms(classId),
      ]);
      setPackages(p);
      setRooms(r);
      setPkg((cur) =>
        cur && p.some((x) => x.id === cur) ? cur : (p[0]?.id ?? ""),
      );
      setNow(Date.now());
    } catch (e) {
      onError(e);
    }
  }, [api, classId, grade, onError]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(t);
  }, [load]);

  const title = (id: string) =>
    packages?.find((p) => p.id === id)?.subject_label ?? id;
  const isActive = (r: AdminRoom) =>
    r.status === "open" && new Date(r.closes_at).getTime() > now;
  const active = rooms?.filter(isActive) ?? [];
  const past = rooms?.filter((r) => !isActive(r)) ?? [];
  const already = active.some(
    (r) => r.package_id === pkg && r.kind !== "remedial",
  );

  const act = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setNotice(null);
    try {
      const m = await fn();
      if (m) setNotice(m);
      await load();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  const open = () =>
    act(async () => {
      const d =
        DURATIONS.find((x) => x.minutes === minutes)?.label ??
        `${minutes} menit`;
      if (
        !window.confirm(
          `Buka ujian ${title(pkg)} untuk ${className} selama ${d}?\nSiswa bisa langsung mengerjakan setelah masuk ke game.`,
        )
      )
        return;
      const r = await api.openRoom(pkg, classId, minutes);
      return `✔ Ujian ${title(pkg)} dibuka sampai ${jam(r.closes_at)}.`;
    });

  const extend = (r: AdminRoom, m: number) =>
    act(async () => {
      const x = await api.extendRoom(r.id, m);
      return `✔ Waktu ${title(r.package_id)} ditambah, kini sampai ${jam(x.closes_at)}.`;
    });

  const close = (r: AdminRoom) =>
    act(async () => {
      if (
        !window.confirm(
          `Tutup ujian ${title(r.package_id)} sekarang?\nSiswa yang belum selesai tidak bisa melanjutkan (jawaban yang sudah masuk tetap tersimpan).`,
        )
      )
        return;
      await api.closeRoom(r.id);
      return `Ujian ${title(r.package_id)} ditutup.`;
    });

  return (
    <>
    <section className="admin-card no-print">
      <h2>Ujian</h2>
      {!ready && (
        <p className="admin-err">
          Kelas ini belum punya kode kelas atau PIN siswa, jadi siswa belum bisa
          masuk game. Buat dulu di bagian Akun siswa.
        </p>
      )}

      {packages && !packages.length ? (
        <p className="admin-note">
          Belum ada paket ujian terbit untuk kelas {grade}.
        </p>
      ) : (
        <div className="admin-open">
          <label>
            Mapel
            <select
              value={pkg}
              onChange={(e) => setPkg(e.target.value)}
              disabled={busy || !packages}
            >
              {packages?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.subject_label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Dibuka selama
            <select
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              disabled={busy}
            >
              {DURATIONS.map((d) => (
                <option key={d.minutes} value={d.minutes}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="admin-btn primary"
            onClick={open}
            disabled={busy || !pkg || already}
          >
            {already ? "Sedang dibuka" : "Buka ujian"}
          </button>
        </div>
      )}
      <p className="admin-note">
        Ujian langsung dibuka dan otomatis tertutup saat waktunya habis. Jawaban
        yang masuk sampai 5 menit setelahnya masih diterima. Nilai otomatis
        tercatat di Penilaian Sumatif salamdeha.org.
      </p>
      {notice && <p className="admin-ok">{notice}</p>}

      {active.length > 0 && (
        <>
          <h3>Sedang dibuka</h3>
          {active.map((r) => (
            <div key={r.id} className="admin-room live">
              <div>
                <b>
                  {r.kind === "remedial" ? "Remidi " : ""}
                  {title(r.package_id)}
                </b>
                {r.kind === "remedial" && (
                  <span>
                    {r.invited ?? 0} peserta · KKM {r.kkm ?? "-"}
                  </span>
                )}
                <span>
                  sampai {jam(r.closes_at)} · sisa {sisa(r.closes_at, now)}
                </span>
                <span>
                  {r.started} mulai · {r.finished} selesai
                  {r.avg !== null
                    ? ` · rata-rata ${String(r.avg).replace(".", ",")}`
                    : ""}
                </span>
              </div>
              <div className="admin-room-actions">
                <button
                  className="admin-btn small"
                  onClick={() => extend(r, 15)}
                  disabled={busy}
                >
                  +15 mnt
                </button>
                <button
                  className="admin-btn small"
                  onClick={() => extend(r, 60)}
                  disabled={busy}
                >
                  +1 jam
                </button>
                <button
                  className="admin-btn small danger"
                  onClick={() => close(r)}
                  disabled={busy}
                >
                  Tutup
                </button>
              </div>
            </div>
          ))}
        </>
      )}

      {past.length > 0 && (
        <>
          <h3>Riwayat</h3>
          {past.map((r) => (
            <div key={r.id} className="admin-room">
              <div>
                <b>
                  {r.kind === "remedial" ? "Remidi " : ""}
                  {title(r.package_id)}
                </b>
                <span>
                  {jam(r.opens_at)} – {jam(r.closes_at)} ·{" "}
                  {r.status === "closed" ? "ditutup" : "waktu habis"}
                </span>
                <span>
                  {r.finished} selesai
                  {r.started > r.finished
                    ? ` · ${r.started - r.finished} tidak selesai`
                    : ""}
                  {r.avg !== null
                    ? ` · rata-rata ${String(r.avg).replace(".", ",")}`
                    : ""}
                </span>
              </div>
              <div className="admin-room-actions">
                <button
                  className="admin-btn small"
                  onClick={() => extend(r, 30)}
                  disabled={busy}
                >
                  Buka lagi 30 mnt
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </section>
    {packages && packages.length > 0 && (
      <RemidiPanel
        api={api}
        classId={classId}
        className={className}
        packages={packages}
        rooms={rooms ?? []}
        now={now}
        onChanged={load}
        onError={onError}
      />
    )}
    </>
  );
}

/** Remidi: guru memilih mapel, KKM, lama waktu, dan siswa peserta (yang di bawah KKM sudah tercentang). */
function RemidiPanel({
  api,
  classId,
  className,
  packages,
  rooms,
  now,
  onChanged,
  onError,
}: {
  api: AdminApi;
  classId: string;
  className: string;
  packages: AdminPackage[];
  rooms: AdminRoom[];
  now: number;
  onChanged: () => Promise<void>;
  onError: (e: unknown) => void;
}) {
  const [pkg, setPkg] = useState(packages[0]?.id ?? "");
  const [kkm, setKkm] = useState(75);
  const [minutes, setMinutes] = useState(60);
  const [cands, setCands] = useState<RemedialCandidate[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!packages.some((p) => p.id === pkg)) setPkg(packages[0]?.id ?? "");
  }, [packages, pkg]);

  const loadCands = useCallback(async () => {
    if (!pkg) return;
    try {
      const c = await api.remedialCandidates(classId, pkg, kkm);
      setCands(c);
      setSel(new Set(c.filter((x) => x.below).map((x) => x.id)));
    } catch (e) {
      setCands(null);
      // SQL 006 belum dijalankan: cukup beri petunjuk di panel ini, jangan mengganggu panel Ujian.
      if (e instanceof AdminError && /quest_remedial_candidates|PGRST202/.test(e.message)) setMissing(true);
      else onError(e);
    }
    // Daftar dimuat ulang saat mapel/kelas/KKM berubah (centang awal = di bawah KKM).
  }, [api, classId, pkg, kkm, onError]);

  useEffect(() => {
    void loadCands();
  }, [loadCands]);

  const title = packages.find((p) => p.id === pkg)?.subject_label ?? pkg;
  const already = rooms.some(
    (r) =>
      r.kind === "remedial" &&
      r.package_id === pkg &&
      r.status === "open" &&
      new Date(r.closes_at).getTime() > now,
  );
  const toggle = (id: string) =>
    setSel((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const open = async () => {
    if (!sel.size) return;
    const d = DURATIONS.find((x) => x.minutes === minutes)?.label ?? `${minutes} menit`;
    if (
      !window.confirm(
        `Buka remidi ${title} untuk ${sel.size} siswa ${className} selama ${d}?\nKKM ${kkm}. Hanya siswa yang dicentang melihat remidi ini.`,
      )
    )
      return;
    setBusy(true);
    setNotice(null);
    try {
      const r = await api.openRemedial(pkg, classId, minutes, kkm, [...sel]);
      setNotice(`✔ Remidi ${title} dibuka untuk ${r.invited} siswa sampai ${jam(r.closes_at)}.`);
      await onChanged();
      await loadCands();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  const nilai = (n: number | null) => (n === null ? "—" : String(n).replace(".", ","));
  const remText = (c: RemedialCandidate) =>
    c.rem_status === "graded"
      ? `selesai · ${nilai(c.rem_score)}`
      : c.rem_status === "in_progress"
        ? "mengerjakan"
        : "";

  return (
    <section className="admin-card no-print">
      <h2>Remidi</h2>
      <p className="admin-note">
        Remidi memakai soal yang sama dengan ujiannya, urutan soal diacak. Hanya siswa yang
        Anda centang yang melihatnya di game. Nilai remidi tercatat terpisah di Penilaian
        Sumatif (nilai ujian asli tidak berubah).
      </p>
      {missing && (
        <p className="admin-err">
          Fitur remidi belum aktif: jalankan file SQL 20261209_quest_006_remidi.sql di Supabase.
        </p>
      )}
      <div className="admin-open">
        <label>
          Mapel
          <select value={pkg} onChange={(e) => setPkg(e.target.value)} disabled={busy}>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.subject_label}
              </option>
            ))}
          </select>
        </label>
        <label>
          KKM
          <input
            type="number"
            min={0}
            max={100}
            value={kkm}
            onChange={(e) => setKkm(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            disabled={busy}
          />
        </label>
        <label>
          Dibuka selama
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} disabled={busy}>
            {DURATIONS.map((d) => (
              <option key={d.minutes} value={d.minutes}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {cands && cands.every((c) => c.score === null) && (
        <p className="admin-note">Belum ada siswa yang nilainya tercatat untuk mapel ini di kelas ini.</p>
      )}
      {cands && cands.length > 0 && (
        <div className="admin-remidi-list">
          {cands.map((c) => (
            <label key={c.id} className={`admin-remidi-row ${c.below ? "below" : ""}`}>
              <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} disabled={busy} />
              <span className="nm">{c.name}</span>
              <span className="sc">{c.score === null ? "belum ikut" : `nilai ${nilai(c.score)}`}</span>
              <span className="rm">{remText(c)}</span>
            </label>
          ))}
        </div>
      )}
      <div className="admin-remidi-actions">
        <button
          className="admin-btn small"
          onClick={() => setSel(new Set((cands ?? []).filter((c) => c.below).map((c) => c.id)))}
          disabled={busy || !cands}
        >
          Hanya di bawah KKM
        </button>
        <button className="admin-btn small" onClick={() => setSel(new Set())} disabled={busy || !sel.size}>
          Kosongkan
        </button>
        <button className="admin-btn primary" onClick={open} disabled={busy || !sel.size || already}>
          {already ? "Remidi sedang dibuka" : `Buka remidi (${sel.size} siswa)`}
        </button>
      </div>
      {notice && <p className="admin-ok">{notice}</p>}
    </section>
  );
}

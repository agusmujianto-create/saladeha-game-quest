import { useCallback, useEffect, useState } from "react";
import { QuestError, type ClassInfo, type JoinedExam, type StudentHome, type SupabaseExamAdapter } from "../exam/SupabaseExamAdapter";
import { sound } from "../audio/sound";

const errText = (e: unknown) => (e instanceof QuestError || e instanceof Error ? e.message : "Terjadi kesalahan. Coba lagi.");

/** Masuk akun siswa: kode kelas (dari kartu) → pilih nama → PIN 4 digit. */
export function StudentLogin({ remote, onLoggedIn, onBack }: { remote: SupabaseExamAdapter; onLoggedIn: () => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [cls, setCls] = useState<ClassInfo | null>(null);
  const [student, setStudent] = useState<{ id: string; name: string } | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => {
    sound.play("error");
    setError(errText(e));
  };

  const findClass = async () => {
    setBusy(true);
    setError(null);
    try {
      setCls(await remote.classLookup(code.trim().toUpperCase()));
      sound.play("submit");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const login = async (s: { id: string; name: string }, p: string) => {
    setBusy(true);
    setError(null);
    try {
      await remote.studentLogin(code.trim().toUpperCase(), s.id, p);
      sound.play("step");
      onLoggedIn();
    } catch (e) {
      setPin("");
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const press = (d: string) => {
    if (busy) return;
    sound.play("blip");
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4 && student) void login(student, next);
  };

  return (
    <div className="screen">
      <div className="panel join">
        {!cls && (
          <>
            <h2>Masuk</h2>
            <p>Ketik kode kelas yang ada di kartumu.</p>
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              onKeyDown={(e) => e.key === "Enter" && code.length === 6 && findClass()}
              placeholder="KODE"
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="Kode kelas"
            />
            <button className="btn-primary" disabled={code.length !== 6 || busy} onClick={findClass}>
              {busy ? "Memeriksa…" : "Lanjut"}
            </button>
          </>
        )}

        {cls && !student && (
          <>
            <div className="intro-world">{cls.class_name}</div>
            <h2>Siapa namamu?</h2>
            <div className="name-grid">
              {cls.students.map((s) => (
                <button
                  key={s.id}
                  className="name-btn"
                  onClick={() => {
                    sound.play("select");
                    setStudent(s);
                    setPin("");
                    setError(null);
                  }}
                >
                  {s.name}
                </button>
              ))}
            </div>
            {!cls.students.length && <p className="err">Belum ada siswa terdaftar di kelas ini.</p>}
          </>
        )}

        {cls && student && (
          <>
            <div className="intro-world">{student.name}</div>
            <h2>Masukkan PIN</h2>
            <div className="pin-dots" aria-label={`${pin.length} dari 4 angka`}>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={i < pin.length ? "on" : ""} />
              ))}
            </div>
            <div className="pin-pad">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "↺"].map((k) => (
                <button
                  key={k}
                  className="pin-key"
                  disabled={busy}
                  onClick={() => (k === "⌫" ? setPin((p) => p.slice(0, -1)) : k === "↺" ? (setStudent(null), setPin("")) : press(k))}
                  aria-label={k === "⌫" ? "Hapus" : k === "↺" ? "Ganti nama" : k}
                >
                  {k}
                </button>
              ))}
            </div>
            {busy && <p>Memeriksa…</p>}
          </>
        )}

        {error && <p className="err">{error}</p>}
        <button
          className="btn-ghost"
          onClick={() => {
            if (student) setStudent(null);
            else if (cls) setCls(null);
            else onBack();
            setError(null);
          }}
        >
          Kembali
        </button>
      </div>
    </div>
  );
}

/** Beranda siswa setelah login: daftar ujian yang sedang dibuka untuk kelasnya. */
export function StudentHomeScreen({ remote, onJoined, onLogout }: { remote: SupabaseExamAdapter; onJoined: (j: JoinedExam) => void; onLogout: () => void }) {
  const [home, setHome] = useState<StudentHome | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setHome(await remote.studentHome());
    } catch (e) {
      setError(errText(e));
      if (e instanceof QuestError && e.code === "QUEST_LOGIN_INVALID") onLogout();
    } finally {
      setBusy(false);
    }
  }, [remote, onLogout]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (roomId: string) => {
    setBusy(true);
    setError(null);
    try {
      sound.play("submit");
      onJoined(await remote.joinRoom(roomId));
    } catch (e) {
      sound.play("error");
      setError(errText(e));
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <div className="panel">
        <div className="intro-world">{home?.class_name ?? ""}</div>
        <h2>Assalamu'alaikum{home ? `, ${home.student.name}` : ""}!</h2>
        {busy && !home && <div className="spinner" />}
        {home && !home.exams.length && (
          <p className="empty-exams">
            Belum ada ujian yang dibuka untuk kelasmu.
            <br />
            Tunggu aba-aba dari guru, ya.
          </p>
        )}
        {home && home.exams.length > 0 && (
          <div className="exam-list">
            {home.exams.map((x) => (
              <button key={x.room_id} className="exam-item" disabled={busy || x.session_status === "graded"} onClick={() => open(x.room_id)}>
                <b>
                  {x.title} Kelas {x.grade}
                </b>
                <span>{x.session_status === "graded" ? "✔ Sudah dikumpulkan" : x.session_status === "in_progress" ? "Lanjutkan" : "Mulai"}</span>
              </button>
            ))}
          </div>
        )}
        {error && <p className="err">{error}</p>}
        <button className="btn-ghost" disabled={busy} onClick={() => void load()}>
          ↻ Muat ulang
        </button>
        <button className="btn-ghost" onClick={onLogout}>
          Keluar
        </button>
      </div>
    </div>
  );
}

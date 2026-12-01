import { useState } from "react";
import { QuestError, type JoinedExam, type RoomInfo, type SupabaseExamAdapter } from "../exam/SupabaseExamAdapter";
import { sound } from "../audio/sound";

/** Masuk ujian tanpa akun: kode ruang dari guru → pilih nama → PIN 4 digit. */
export function JoinScreen({ remote, onJoined, onBack }: { remote: SupabaseExamAdapter; onJoined: (j: JoinedExam) => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [student, setStudent] = useState<{ id: string; name: string } | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => {
    sound.play("error");
    setError(e instanceof QuestError || e instanceof Error ? e.message : "Terjadi kesalahan. Coba lagi.");
  };

  const findRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      setRoom(await remote.lookupRoom(code.trim().toUpperCase()));
      sound.play("submit");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const join = async (s: { id: string; name: string }, p: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const j = await remote.join(code.trim().toUpperCase(), s.id, p);
      sound.play("step");
      onJoined(j);
    } catch (e) {
      setPin("");
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const pickStudent = (s: { id: string; name: string }) => {
    sound.play("select");
    setStudent(s);
    setPin("");
    setError(null);
    if (room && !room.require_pin) void join(s, null);
  };

  const press = (d: string) => {
    if (busy) return;
    sound.play("blip");
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4 && student) void join(student, next);
  };

  return (
    <div className="screen">
      <div className="panel join">
        {!room && (
          <>
            <h2>Masuk Ujian</h2>
            <p>Ketik kode ruang yang ditulis guru di papan.</p>
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              onKeyDown={(e) => e.key === "Enter" && code.length === 6 && findRoom()}
              placeholder="KODE"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="Kode ruang ujian"
            />
            <button className="btn-primary" disabled={code.length !== 6 || busy} onClick={findRoom}>
              {busy ? "Memeriksa…" : "Lanjut"}
            </button>
          </>
        )}

        {room && !student && (
          <>
            <div className="intro-world">
              {room.package.title} Kelas {room.package.grade} · {room.class_name}
            </div>
            <h2>Siapa namamu?</h2>
            <div className="name-grid">
              {room.students.map((s) => (
                <button key={s.id} className="name-btn" onClick={() => pickStudent(s)} disabled={busy}>
                  {s.name}
                </button>
              ))}
            </div>
            {!room.students.length && <p className="err">Belum ada siswa terdaftar di kelas ini.</p>}
          </>
        )}

        {room && student && room.require_pin && (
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
            else if (room) setRoom(null);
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

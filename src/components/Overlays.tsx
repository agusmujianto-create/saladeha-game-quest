import { useEffect, useMemo, useState } from "react";
import { artUrl } from "../game/art/manifest";
import type { DialogLine } from "../state/quest";
import type { ExamResult, PublicQuestion } from "../exam/types";
import type { SaveStatus } from "../exam/AnswerQueue";
import type { WorldDef } from "../content/worlds";
import { sound } from "../audio/sound";

// ---------- suara (kelas bawah) ----------

export function speak(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "id-ID";
    u.rate = 0.92;
    const v = synth.getVoices().find((x) => x.lang.startsWith("id"));
    if (v) u.voice = v;
    synth.speak(u);
  } catch {
    /* perangkat tanpa TTS */
  }
}

function SpeakBtn({ text }: { text: string }) {
  return (
    <button className="speak-btn" onClick={(e) => { e.stopPropagation(); speak(text); }} aria-label="Dengarkan">
      🔊
    </button>
  );
}

// ---------- dialog ----------

export function DialogBox({
  lines,
  speakerName,
  speakerLook,
  onDone,
}: {
  lines: DialogLine[];
  speakerName: (id: string) => string;
  speakerLook: (id: string) => string | null;
  onDone: () => void;
}) {
  const [i, setI] = useState(0);
  const line = lines[i];
  const [shown, setShown] = useState(0);

  useEffect(() => {
    setShown(0);
    const id = setInterval(() => setShown((n) => (n >= line.text.length ? n : n + 2)), 18);
    return () => clearInterval(id);
  }, [line]);

  const next = () => {
    if (shown < line.text.length) return setShown(line.text.length);
    if (i + 1 < lines.length) {
      sound.play("talk");
      setI(i + 1);
    } else onDone();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "e" || e.key === "E" || e.key === " " || e.key === "Enter") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const look = speakerLook(line.speaker);
  const name = speakerName(line.speaker);
  return (
    <div className="dialog-wrap" onClick={next}>
      <div className="dialog">
        {look && (
          <div className="portrait">
            <img src={artUrl(`${look}-down-0`)} alt="" />
          </div>
        )}
        <div className="dialog-body">
          {name && <div className="dialog-name">{name}</div>}
          <p>{line.text.slice(0, shown)}</p>
          <div className="dialog-foot">
            <SpeakBtn text={line.text} />
            <span className="dialog-next">{i + 1 < lines.length ? "Lanjut ▸" : "Tutup ▸"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- soal ----------

const SUBJECT_LABEL = { diniyah: "Diniyah", science: "Sains" } as const;

export function QuestionPanel({ q, index, total, onSubmit }: { q: PublicQuestion; index: number; total: number; onSubmit: (value: string) => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const isImage = q.question_type === "image_choice";
  const isTF = q.question_type === "true_false";
  const audio = useMemo(() => [q.question_text, ...q.options.map((o, n) => `${isTF ? "" : `Pilihan ${n + 1}, `}${o.label}`)].join(". "), [q, isTF]);

  return (
    <div className="modal-wrap">
      <div className="question">
        <div className="q-head">
          <span className={`chip chip-${q.subject}`}>{SUBJECT_LABEL[q.subject]}</span>
          <span className="q-count">Tantangan {index} dari {total}</span>
        </div>
        <div className="q-text">
          <p>{q.question_text}</p>
          <SpeakBtn text={audio} />
        </div>
        <div className={`options ${isImage ? "options-img" : ""} ${isTF ? "options-tf" : ""}`}>
          {q.options.map((o) => (
            <button key={o.value} className={`option ${sel === o.value ? "selected" : ""} ${isTF ? `tf-${o.value}` : ""}`}
              onClick={() => {
                sound.play("select");
                setSel(o.value);
              }}
            >
              {o.image && <img src={artUrl(o.image)} alt="" />}
              <span>{isTF ? (o.value === "true" ? "✔ " : "✘ ") : ""}{o.label}</span>
            </button>
          ))}
        </div>
        <button className="btn-primary" disabled={!sel} onClick={() => sel && onSubmit(sel)}>
          Kirim Jawaban
        </button>
        <p className="q-note">Jawaban tidak bisa diubah setelah dikirim.</p>
      </div>
    </div>
  );
}

// ---------- HUD ----------

export function Hud(props: {
  title: string;
  objective: string;
  step: number;
  steps: number;
  xp: number;
  collect: { have: number; need: number } | null;
  save: SaveStatus;
  pending: number;
  onMap: () => void;
}) {
  const { title, objective, step, steps, xp, collect, save, pending, onMap } = props;
  const saveText = save === "retrying" ? "Koneksi bermasalah, mencoba lagi…" : save === "saving" || pending ? "Menyimpan jawaban…" : "Jawaban tersimpan";
  return (
    <div className="hud">
      <div className="hud-quest">
        <div className="hud-title">{title}</div>
        <div className="hud-obj">
          <span className="hud-dot">!</span>
          {objective}
          {collect && <b> ({collect.have}/{collect.need})</b>}
        </div>
        <div className="hud-progress"><i style={{ width: `${(step / steps) * 100}%` }} /></div>
      </div>
      <div className="hud-right">
        <div className="hud-row">
          <button className="hud-map" onClick={onMap} aria-label="Peta dunia">
            🗺️
          </button>
          <div className="hud-xp">⭐ {xp} XP</div>
        </div>
        <div className={`hud-save save-${save === "retrying" ? "bad" : save === "saving" || pending ? "busy" : "ok"}`}>{saveText}</div>
      </div>
    </div>
  );
}

export function Toast({ text }: { text: string }) {
  return <div className="toast">{text}</div>;
}

// ---------- hasil ----------

export function ResultPanel({ result, xp, onRestart }: { result: ExamResult; xp: number; onRestart: () => void }) {
  return (
    <div className="modal-wrap">
      <div className="result">
        <Confetti />
        <div className="result-badge">🏆</div>
        <h2>UAS Selesai!</h2>
        <p className="result-sub">Semua misi sudah kamu selesaikan</p>
        <div className="result-grid">
          <div className="result-card">
            <div className="result-num">{result.score}</div>
            <div className="result-lbl">Nilai Akademik</div>
          </div>
          <div className="result-card xp">
            <div className="result-num">{xp}</div>
            <div className="result-lbl">XP Petualangan</div>
          </div>
        </div>
        <div className="result-break">
          {result.breakdown.map((b) => (
            <div key={b.subject} className="break-row">
              <span>{SUBJECT_LABEL[b.subject]}</span>
              <div className="break-bar"><i className={`bar-${b.subject}`} style={{ width: `${b.percent}%` }} /></div>
              <b>{b.earned}/{b.max}</b>
            </div>
          ))}
        </div>
        <p className="result-note">Nilai dihitung oleh server dari jawabanmu. XP tidak memengaruhi nilai.</p>
        <button className="btn-primary" onClick={onRestart}>Main Lagi (mode dev)</button>
      </div>
    </div>
  );
}

// ---------- quest selesai ----------

export function QuestComplete({ world, xp, answered, total, onMap }: { world: WorldDef; xp: number; answered: number; total: number; onMap: () => void }) {
  return (
    <div className="modal-wrap">
      <div className="result quest-done">
        <Confetti />
        <div className="result-badge">{world.emoji}</div>
        <h2>Misi Selesai!</h2>
        <p className="result-sub">
          {world.quest.title} · {world.name}
        </p>
        <div className="result-grid">
          <div className="result-card xp">
            <div className="result-num">{xp}</div>
            <div className="result-lbl">XP diperoleh</div>
          </div>
          <div className="result-card">
            <div className="result-num">
              {answered}/{total}
            </div>
            <div className="result-lbl">Tantangan dijawab</div>
          </div>
        </div>
        <p className="result-note">Nilai akan dihitung setelah semua misi selesai dan jawaban dikumpulkan.</p>
        <button className="btn-primary" onClick={onMap}>
          Kembali ke Peta
        </button>
      </div>
    </div>
  );
}

const CONFETTI_COLORS = ["#f7c843", "#e5788f", "#4fb3e8", "#2f9a6a", "#ffffff"];

export function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        dur: 1.6 + Math.random() * 1.4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rot: Math.random() * 360,
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, transform: `rotate(${p.rot}deg)` }} />
      ))}
    </div>
  );
}

export function MuteButton() {
  const [, force] = useState(0);
  useEffect(() => sound.subscribe(() => force((n) => n + 1)), []);
  return (
    <button className="mute-btn" onClick={() => sound.toggleMute()} aria-label={sound.muted ? "Nyalakan suara" : "Matikan suara"}>
      {sound.muted ? "🔇" : "🔊"}
    </button>
  );
}

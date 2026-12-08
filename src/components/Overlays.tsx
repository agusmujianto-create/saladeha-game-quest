import { useEffect, useMemo, useState } from "react";
import { artUrl } from "../game/art/manifest";
import type { DialogLine } from "../state/quest";
import type { ExamResult, Level, PublicQuestion } from "../exam/types";
import type { SaveStatus } from "../exam/AnswerQueue";
import { LEVEL_INFO } from "../content/catalog";
import { sound } from "../audio/sound";
import { Rich, hasArabic, splitArabic } from "./Rich";
import { PuzzlePanel } from "./PuzzlePanel";

// ---------- suara (kelas bawah) ----------

export function speak(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const voices = synth.getVoices();
    const idVoice = voices.find((x) => x.lang.startsWith("id"));
    const arVoice = voices.find((x) => x.lang.startsWith("ar"));
    // Bagian berhuruf Arab dibacakan dengan suara Arab (bila tersedia di perangkat).
    for (const part of splitArabic(text)) {
      const t = part.text.trim();
      if (!t || /^[\s.,!?:;()…"“”-]+$/.test(t)) continue;
      const u = new SpeechSynthesisUtterance(t);
      u.lang = part.ar ? "ar-SA" : "id-ID";
      u.rate = part.ar ? 0.8 : 0.92;
      const v = part.ar ? arVoice : idVoice;
      if (v) u.voice = v;
      synth.speak(u);
    }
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

const TYPE_HINT: Partial<Record<PublicQuestion["question_type"], string>> = {
  multiple_choice: "Pilih SEMUA jawaban yang benar.",
  ordering: "Gunakan tombol ▲ ▼ untuk menyusun urutan dari atas ke bawah.",
};

/** Soal logika bergambar (ABK) memakai panel sendiri; selain itu panel teks biasa. */
export function QuestionPanel(props: QuestionPanelProps) {
  if (props.q.question_type === "puzzle" && props.q.puzzle) {
    return <PuzzlePanel q={props.q} index={props.index} total={props.total} onSubmit={props.onSubmit} />;
  }
  return <TextQuestionPanel {...props} />;
}

type QuestionPanelProps = {
  q: PublicQuestion;
  index: number;
  total: number;
  subjectLabel: string;
  levelLabel: string;
  autoRead: boolean;
  large: boolean;
  onSubmit: (value: string | string[]) => void;
};

function TextQuestionPanel(props: QuestionPanelProps) {
  const { q, index, total, subjectLabel, levelLabel, autoRead, large, onSubmit } = props;
  const type = q.question_type;
  const isImage = type === "image_choice";
  const isTF = type === "true_false";
  const isMulti = type === "multiple_choice";
  const isOrder = type === "ordering";

  const [single, setSingle] = useState<string | null>(null);
  const [multi, setMulti] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>(() => q.options.map((o) => o.value));
  const [touched, setTouched] = useState(false);

  const label = (v: string) => q.options.find((o) => o.value === v)?.label ?? v;
  const audio = useMemo(() => {
    const parts: string[] = [];
    if (q.stimulus?.title) parts.push(q.stimulus.title);
    if (q.stimulus?.text) parts.push(q.stimulus.text);
    parts.push(q.question_text);
    q.options.forEach((o, n) => parts.push(`${isTF ? "" : `Pilihan ${n + 1}, `}${o.label}`));
    return parts.join(". ");
  }, [q, isTF]);

  useEffect(() => {
    if (autoRead) speak(audio);
  }, [autoRead, audio]);

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    sound.play("select");
    setTouched(true);
    setOrder((o) => {
      const a = [...o];
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    });
  };

  const ready = isOrder ? touched : isMulti ? multi.length > 0 : single !== null;
  const submit = () => {
    if (!ready) return;
    onSubmit(isOrder ? order : isMulti ? q.options.map((o) => o.value).filter((v) => multi.includes(v)) : single!);
  };

  return (
    <div className="modal-wrap">
      <div className={`question ${large ? "q-large" : ""}`}>
        <div className="q-head">
          <span className="chip chip-subject">{subjectLabel}</span>
          <span className={`chip chip-level lv-${q.level}`}>{levelLabel}</span>
          <span className="q-count">
            Tantangan {index} dari {total}
          </span>
        </div>

        {q.stimulus && (
          <div className="stimulus">
            {q.stimulus.title && <div className="stim-title">📜 {q.stimulus.title}</div>}
            {q.stimulus.text && (
              <p className="stim-text">
                {q.stimulus.text.split(/\n/).map((line, i) => (
                  <span key={i} className="stim-line" dir="auto">
                    <Rich text={line} />
                  </span>
                ))}
              </p>
            )}
            {q.stimulus.image && <img src={artUrl(q.stimulus.image)} alt="" />}
            {q.stimulus.table && (
              <table>
                <thead>
                  <tr>
                    {q.stimulus.table[0].map((h) => (
                      <th key={h}><Rich text={h} /></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {q.stimulus.table.slice(1).map((row) => (
                    <tr key={row.join("|")}>
                      {row.map((c, i) => (
                        <td key={i}><Rich text={c} /></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <div className="q-text">
          <p>
            <Rich text={q.question_text} />
          </p>
          <SpeakBtn text={audio} />
        </div>
        {TYPE_HINT[type] && <p className="q-hint">{TYPE_HINT[type]}</p>}

        {isOrder ? (
          <ol className="order-list">
            {order.map((v, i) => (
              <li key={v} className="order-item">
                <span className="order-num">{i + 1}</span>
                <span className="order-label"><Rich text={label(v)} /></span>
                <span className="order-btns">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Naikkan">
                    ▲
                  </button>
                  <button onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label="Turunkan">
                    ▼
                  </button>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <div className={`options ${isImage ? "options-img" : ""} ${isTF ? "options-tf" : ""}`}>
            {q.options.map((o) => {
              const on = isMulti ? multi.includes(o.value) : single === o.value;
              return (
                <button
                  key={o.value}
                  className={`option ${on ? "selected" : ""} ${hasArabic(o.label) && !/[A-Za-z]/.test(o.label) ? "opt-ar" : ""}`}
                  aria-pressed={on}
                  onClick={() => {
                    sound.play("select");
                    if (isMulti) setMulti((m) => (m.includes(o.value) ? m.filter((x) => x !== o.value) : [...m, o.value]));
                    else setSingle(o.value);
                  }}
                >
                  {isMulti && <span className="check">{on ? "☑" : "☐"}</span>}
                  {o.image && <img src={artUrl(o.image)} alt="" />}
                  <span>
                    {isTF ? (o.value === "true" ? "✔ " : "✘ ") : ""}
                    <Rich text={o.label} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button className="btn-primary" disabled={!ready} onClick={submit}>
          Kirim Jawaban
        </button>
        <p className="q-note">{isOrder && !touched ? "Susun dulu urutannya, lalu kirim." : "Jawaban tidak bisa diubah setelah dikirim."}</p>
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
  /** Sisa waktu ujian, null bila tanpa batas. */
  timeLeft?: string | null;
  /** true bila sisa waktu ≤ 5 menit. */
  timeLow?: boolean;
}) {
  const { title, objective, step, steps, xp, collect, save, pending, onMap, timeLeft, timeLow } = props;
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
        {timeLeft && <div className={`hud-time ${timeLow ? "low" : ""}`}>⏰ {timeLeft}</div>}
        <div className={`hud-save save-${save === "retrying" ? "bad" : save === "saving" || pending ? "busy" : "ok"}`}>{saveText}</div>
      </div>
    </div>
  );
}

export function Toast({ text }: { text: string }) {
  return <div className="toast">{text}</div>;
}

// ---------- hasil ----------

export function ResultPanel(props: { result: ExamResult; xp: number; title: string; studentName?: string | null; backLabel?: string; onBack: () => void }) {
  const { result, xp, title, studentName, backLabel, onBack } = props;
  return (
    <div className="modal-wrap">
      <div className="result">
        <Confetti />
        <div className="result-badge">🏆</div>
        <h2>{title} Selesai!</h2>
        <p className="result-sub">{studentName ? `${studentName} · ` : ""}
          {result.answered >= result.total ? "Semua tantangan sudah kamu jawab" : `Kamu menjawab ${result.answered} dari ${result.total} tantangan`}
        </p>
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
            <div key={b.level} className="break-row">
              <span>
                {LEVEL_INFO[b.level].stars} {LEVEL_INFO[b.level].name}
                <small> bobot {b.weight}%</small>
              </span>
              <div className="break-bar">
                <i className={`bar-${b.level}`} style={{ width: `${b.percent}%` }} />
              </div>
              <b>
                {b.correct}/{b.total}
              </b>
            </div>
          ))}
        </div>
        <p className="result-note">
          Nilai dihitung server dari jawabanmu, berbobot per level. XP tidak memengaruhi nilai.
          {!result.process_measured && " Komponen Proses (10%) belum diukur, jadi bobot level dinormalisasi."}
        </p>
        <button className="btn-primary" onClick={onBack}>
          {backLabel ?? "Kembali ke Daftar Ujian"}
        </button>
      </div>
    </div>
  );
}

// ---------- level selesai ----------

export function QuestComplete({ level, questTitle, xp, answered, total, onMap }: { level: Level; questTitle: string; xp: number; answered: number; total: number; onMap: () => void }) {
  const info = LEVEL_INFO[level];
  return (
    <div className="modal-wrap">
      <div className="result quest-done">
        <Confetti />
        <div className="result-badge">{info.stars}</div>
        <h2>Level {info.name} Selesai!</h2>
        <p className="result-sub">{questTitle}</p>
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
        <p className="result-note">Nilai dihitung setelah ketiga level selesai dan jawaban dikumpulkan.</p>
        <button className="btn-primary" onClick={onMap}>
          Kembali ke Peta Level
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

// ---------- umpan balik latihan ----------

export function FeedbackPanel({ fb, onNext }: { fb: { correct: boolean; answerLabel: string; explain: string }; onNext: () => void }) {
  // Soal logika bergambar (tanpa pembahasan tertulis): umpan balik besar + suara, tanpa teks.
  if (!fb.explain && !fb.answerLabel) {
    return <PuzzleFeedback ok={fb.correct} onNext={onNext} />;
  }
  return (
    <div className="modal-wrap">
      <div className={`feedback ${fb.correct ? "fb-ok" : "fb-no"}`}>
        <div className="fb-badge">{fb.correct ? "✔" : "✘"}</div>
        <h2>{fb.correct ? "Benar! MasyaAllah" : "Belum tepat"}</h2>
        {!fb.correct && (
          <p className="fb-answer">
            Jawaban yang benar: <b><Rich text={fb.answerLabel} /></b>
          </p>
        )}
        <p className="fb-explain">
          <span>💡 Pembahasan</span>
          <Rich text={fb.explain} />
        </p>
        <button className="btn-primary" onClick={onNext} autoFocus>
          Lanjut
        </button>
      </div>
    </div>
  );
}

function PuzzleFeedback({ ok, onNext }: { ok: boolean; onNext: () => void }) {
  useEffect(() => {
    speak(ok ? "Hebat! Kamu benar!" : "Ayo, coba lagi nanti ya. Semangat!");
  }, [ok]);
  return (
    <div className="modal-wrap">
      <div className={`feedback pz-feedback ${ok ? "fb-ok" : "fb-no"}`}>
        <div className="pz-big">{ok ? "🌟" : "💪"}</div>
        <button className="btn-primary puzzle-ok" onClick={onNext} autoFocus aria-label="Lanjut">
          ▶
        </button>
      </div>
    </div>
  );
}

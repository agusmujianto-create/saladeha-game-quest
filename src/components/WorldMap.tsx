import { useEffect, useState } from "react";
import { WORLDS, type WorldDef } from "../content/worlds";
import { artUrl } from "../game/art/manifest";
import type { QuestState } from "../state/quest";
import type { AnswerQueue } from "../exam/AnswerQueue";
import { MuteButton } from "./Overlays";

type Status = "locked" | "open" | "progress" | "done";

function statusOf(w: WorldDef, progress: Record<string, QuestState>): Status {
  const s = progress[w.quest.id];
  if (s?.finished) return "done";
  if (s && s.stepIndex > 0) return "progress";
  if (w.requires && !progress[w.requires]?.finished) return "locked";
  return "open";
}

const LABEL: Record<Status, string> = { locked: "🔒 Terkunci", open: "Tersedia", progress: "Sedang berjalan", done: "✔ Selesai" };

export function WorldMap(props: {
  look: "boy" | "girl";
  progress: Record<string, QuestState>;
  queue: AnswerQueue;
  totalQuestions: number;
  onEnter: (w: WorldDef) => void;
  onSubmit: () => void;
}) {
  const { look, progress, queue, totalQuestions, onEnter, onSubmit } = props;
  const [, force] = useState(0);
  useEffect(() => queue.subscribe(() => force((n) => n + 1)), [queue]);
  const [confirm, setConfirm] = useState(false);

  const xp = Object.values(progress).reduce((n, s) => n + s.xp, 0);
  const allDone = WORLDS.every((w) => progress[w.quest.id]?.finished);
  const answered = queue.locked.size;

  return (
    <div className="screen map-screen">
      <div className="map">
        <h2 className="map-title">Peta Dunia Salamdeha</h2>
        <div className="map-route" aria-hidden />
        <div className="map-worlds">
          {WORLDS.map((w, i) => {
            const st = statusOf(w, progress);
            const s = progress[w.quest.id];
            const pct = s ? Math.round((s.stepIndex / w.quest.steps.length) * 100) : 0;
            return (
              <div key={w.id} className={`world-card world-${i} st-${st}`}>
                <div className="world-emoji">{w.emoji}</div>
                <div className="world-name">{w.name}</div>
                <div className="world-theme">{w.theme}</div>
                <div className="world-quest">Misi: {w.quest.title}</div>
                <div className="hud-progress">
                  <i style={{ width: `${pct}%` }} />
                </div>
                <span className={`world-status s-${st}`}>{LABEL[st]}</span>
                <button className="btn-primary" disabled={st === "locked"} onClick={() => onEnter(w)}>
                  {st === "done" ? "Kunjungi Lagi" : st === "progress" ? "Lanjutkan" : st === "locked" ? "Selesaikan misi sebelumnya" : "Masuk"}
                </button>
              </div>
            );
          })}
        </div>

        <div className="map-foot">
          <img src={artUrl(`${look}-down-0`)} alt="" className="map-avatar" />
          <div className="map-stats">
            <b>⭐ {xp} XP</b>
            <span>
              Jawaban: {answered}/{totalQuestions}
              {queue.pending > 0 ? " · menyimpan…" : " · tersimpan"}
            </span>
          </div>
          <button className="btn-primary map-submit" disabled={!allDone} onClick={() => setConfirm(true)}>
            📨 Kumpulkan Jawaban UAS
          </button>
        </div>
        {!allDone && <p className="map-hint">Selesaikan semua misi untuk mengumpulkan jawaban UAS.</p>}
      </div>

      {confirm && (
        <div className="modal-wrap">
          <div className="panel">
            <h2>Kumpulkan jawaban?</h2>
            <p>
              Kamu sudah menjawab {answered} dari {totalQuestions} tantangan. Setelah dikumpulkan, jawaban tidak bisa diubah lagi.
            </p>
            <button className="btn-primary" onClick={onSubmit}>
              Ya, Kumpulkan
            </button>
            <button className="btn-ghost" onClick={() => setConfirm(false)}>
              Belum
            </button>
          </div>
        </div>
      )}
      <MuteButton />
    </div>
  );
}

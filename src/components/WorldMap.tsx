import { useEffect, useState } from "react";
import { LEVEL_INFO, questsFor, type PackageDef } from "../content/catalog";
import { artUrl } from "../game/art/manifest";
import type { QuestState } from "../state/quest";
import type { AnswerQueue } from "../exam/AnswerQueue";
import type { ExamResult, Level } from "../exam/types";
import { MuteButton } from "./Overlays";

export const progressKey = (pkg: string, level: Level) => `${pkg}:${level}`;

// ---------- daftar ujian ----------

export function ExamSelect(props: {
  heading?: string;
  subheading?: string;
  onBack?: () => void;
  packages: PackageDef[];
  grade: number;
  onGrade: (g: number) => void;
  progress: Record<string, QuestState>;
  results: Record<string, ExamResult>;
  onOpen: (pkg: PackageDef) => void;
}) {
  const { heading, subheading, onBack, packages, grade, onGrade, progress, results, onOpen } = props;
  const list = packages.filter((p) => p.grade === grade);
  return (
    <div className="screen map-screen">
      <div className="map">
        <h2 className="map-title">{heading ?? "Pilih Ujian"}</h2>
        {subheading && <p className="map-sub">{subheading}</p>}
        <div className="grade-tabs" role="tablist">
          {[1, 2, 3, 4, 5, 6].map((g) => {
            const has = packages.some((p) => p.grade === g);
            return (
              <button key={g} role="tab" aria-selected={g === grade} className={`grade-tab ${g === grade ? "on" : ""}`} disabled={!has} onClick={() => onGrade(g)} title={has ? "" : "Soal belum tersedia"}>
                Kelas {g}
              </button>
            );
          })}
        </div>
        <div className="map-worlds">
          {list.map((pkg) => {
            const done = pkg.levels.filter((l) => progress[progressKey(pkg.package_id, l.level)]?.finished).length;
            const res = results[pkg.package_id];
            const worlds = questsFor(pkg).map((l) => l.world);
            return (
              <div key={pkg.package_id} className={`world-card ${res ? "st-done" : ""}`}>
                <div className="world-emoji">{worlds.map((w) => w.emoji).join(" → ")}</div>
                <div className="world-name">
                  {pkg.title} Kelas {pkg.grade}
                </div>
                <div className="world-theme">
                  {worlds.length} dunia · {pkg.questions.length} tantangan · {pkg.duration_minutes} menit
                </div>
                <div className="level-dots">
                  {pkg.levels.map((l) => (
                    <span key={l.level} className={progress[progressKey(pkg.package_id, l.level)]?.finished ? "on" : ""}>
                      {LEVEL_INFO[l.level].stars}
                    </span>
                  ))}
                </div>
                <span className={`world-status ${res ? "s-done" : done ? "s-progress" : ""}`}>
                  {res ? `✔ Selesai · nilai ${res.score}` : done ? `${done}/3 level selesai` : "Belum dimulai"}
                </span>
                <button className="btn-primary" onClick={() => onOpen(pkg)}>
                  {res ? "Lihat Hasil" : done ? "Lanjutkan" : "Mulai"}
                </button>
                <p className="draft-note">{pkg.review_status}</p>
              </div>
            );
          })}
        </div>
        {!list.length && <p className="map-hint">Soal untuk kelas ini belum tersedia.</p>}
        {onBack && (
          <button className="btn-ghost map-home" onClick={onBack}>
            ← Kembali
          </button>
        )}
      </div>
      <MuteButton />
    </div>
  );
}

// ---------- peta level dalam satu paket ----------

export type LevelStatus = "locked" | "open" | "progress" | "done";

export function levelStatus(pkg: PackageDef, level: Level, progress: Record<string, QuestState>): LevelStatus {
  const s = progress[progressKey(pkg.package_id, level)];
  if (s?.finished) return "done";
  if (s && s.stepIndex > 0) return "progress";
  const i = pkg.levels.findIndex((l) => l.level === level);
  // Di UAS level berikutnya terbuka setelah level sebelumnya SELESAI (bukan lulus).
  if (i > 0 && !progress[progressKey(pkg.package_id, pkg.levels[i - 1].level)]?.finished) return "locked";
  return "open";
}

const STATUS_LABEL: Record<LevelStatus, string> = { locked: "🔒 Terkunci", open: "Terbuka", progress: "Sedang berjalan", done: "✔ Selesai" };

export function LevelMap(props: {
  pkg: PackageDef;
  look: "boy" | "girl";
  progress: Record<string, QuestState>;
  queue: AnswerQueue;
  onEnter: (level: Level) => void;
  onSubmit: () => void;
  onBack?: () => void;
  /** Sisa waktu ujian (mis. "12:05"), null bila tanpa batas waktu. */
  timeLeft?: string | null;
}) {
  const { pkg, look, progress, queue, onEnter, onSubmit, onBack, timeLeft } = props;
  const [, force] = useState(0);
  useEffect(() => queue.subscribe(() => force((n) => n + 1)), [queue]);
  const [confirm, setConfirm] = useState(false);

  const levels = questsFor(pkg);
  const xp = levels.reduce((n, l) => n + (progress[progressKey(pkg.package_id, l.level)]?.xp ?? 0), 0);
  const allDone = levels.every((l) => levelStatus(pkg, l.level, progress) === "done");
  const answered = queue.locked.size;
  const total = pkg.questions.length;

  return (
    <div className="screen map-screen">
      <div className="map">
        <h2 className="map-title">
          {pkg.title} Kelas {pkg.grade}
        </h2>
        <div className="level-path">
          {levels.map(({ level, quest, world }, i) => {
            const st = levelStatus(pkg, level, progress);
            const info = LEVEL_INFO[level];
            const s = progress[progressKey(pkg.package_id, level)];
            const pct = s ? Math.round((s.stepIndex / quest.steps.length) * 100) : 0;
            const n = pkg.questions.filter((q) => q.level === level).length;
            return (
              <div key={level} className={`world-card level-card lv-${level} st-${st}`}>
                <div className="level-num">Level {i + 1}</div>
                <div className="world-emoji">{world.emoji}</div>
                <div className="world-name">
                  {info.stars} {info.name}
                </div>
                <div className="world-place">{world.name}</div>
                <div className="world-theme">
                  {info.desc} · {n} soal
                </div>
                <div className="world-quest">Misi: {quest.title}</div>
                <div className="world-tier">🎮 {world.tier}</div>
                <div className="hud-progress">
                  <i style={{ width: `${pct}%` }} />
                </div>
                <span className={`world-status s-${st}`}>{STATUS_LABEL[st]}</span>
                <button className="btn-primary" disabled={st === "locked"} onClick={() => onEnter(level)}>
                  {st === "done" ? "Kunjungi Lagi" : st === "progress" ? "Lanjutkan" : st === "locked" ? "Selesaikan level sebelumnya" : "Masuk"}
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
              Jawaban: {answered}/{total}
              {queue.pending > 0 ? " · menyimpan…" : " · tersimpan"}
            </span>
          </div>
          {onBack && (
            <button className="btn-ghost map-back" onClick={onBack}>
              ← Daftar Ujian
            </button>
          )}
          <button className="btn-primary map-submit" onClick={() => setConfirm(true)}>
            📨 Kumpulkan Jawaban
          </button>
        </div>
        {timeLeft && <p className="map-timer">⏰ Sisa waktu {timeLeft} · jawaban dikumpulkan otomatis saat waktu habis</p>}
        {!allDone && <p className="map-hint">Kamu boleh mengumpulkan kapan saja. Soal yang belum dijawab dihitung salah.</p>}
      </div>

      {confirm && (
        <div className="modal-wrap">
          <div className="panel">
            <h2>Kumpulkan jawaban?</h2>
            <p>
              Kamu sudah menjawab {answered} dari {total} tantangan.
              {answered < total && ` ${total - answered} soal yang belum dijawab akan dihitung salah.`} Setelah dikumpulkan, jawaban tidak bisa diubah lagi.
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

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { WorldDef } from "./content/worlds";
import { createBridge, type VirtualStick } from "./game/bridge";
import type { GameContext } from "./game/context";
import { artUrl } from "./game/art/manifest";
import { QuestStore, type DialogLine, type QuestState } from "./state/quest";
import { LocalDevExamAdapter } from "./exam/LocalDevExamAdapter";
import { AnswerQueue } from "./exam/AnswerQueue";
import type { ExamAdapter, ExamResult, ExamSession, PublicQuestion } from "./exam/types";
import { GameContainer } from "./components/GameContainer";
import { TouchControls } from "./components/TouchControls";
import { DialogBox, Hud, MuteButton, QuestComplete, QuestionPanel, ResultPanel, Toast, speak } from "./components/Overlays";
import { WorldMap } from "./components/WorldMap";
import { sound } from "./audio/sound";

const PACKAGE_ID = "pkg-uas-demo";
const PROGRESS_KEY = "sq-dev-progress";
const devAdapter = new LocalDevExamAdapter({ failRate: 0.15 });
const adapter: ExamAdapter = devAdapter;

type Look = "boy" | "girl";
type Screen = "title" | "character" | "map" | "intro" | "play" | "submitting" | "result";
type Progress = Record<string, QuestState>;

interface Saved {
  look: Look;
  quests: Progress;
}

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    return v && v.quests ? (v as Saved) : null;
  } catch {
    return null;
  }
}

const isTouch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

const withRetry = async <T,>(fn: () => Promise<T>, tries = 4): Promise<T> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= tries) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
};

export default function App() {
  const [saved] = useState(loadSaved);
  const [screen, setScreen] = useState<Screen>("title");
  const [look, setLook] = useState<Look>(saved?.look ?? "boy");
  const [progress, setProgress] = useState<Progress>({});
  const [session, setSession] = useState<ExamSession | null>(null);
  const [queue, setQueue] = useState<AnswerQueue | null>(null);
  const [world, setWorld] = useState<WorldDef | null>(null);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (screen === "title") return;
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ look, quests: progress }));
    } catch {
      /* abaikan */
    }
  }, [look, progress, screen]);

  const start = async (resume: boolean) => {
    sound.unlock();
    sound.play("select");
    setError(null);
    try {
      if (!resume) devAdapter.reset();
      const s = await withRetry(() => adapter.start(PACKAGE_ID));
      const q = new AnswerQueue(adapter, s.session_id);
      for (const id of Object.keys(s.saved_answers)) {
        q.confirmed.add(id);
        q.locked.add(id);
      }
      setSession(s);
      setQueue(q);
      if (resume && saved) {
        setProgress(saved.quests);
        setLook(saved.look);
      } else setProgress({});
      if (s.status === "graded") {
        setResult(await withRetry(() => adapter.finalize(s.session_id)));
        setScreen("result");
      } else setScreen(resume ? "map" : "character");
    } catch (e) {
      sound.play("error");
      setError(e instanceof Error ? e.message : "Gagal memulai. Coba lagi.");
    }
  };

  const submitExam = async () => {
    if (!session || !queue) return;
    setScreen("submitting");
    await queue.drain();
    const r = await withRetry(() => adapter.finalize(session.session_id), 50);
    setResult(r);
    sound.play("complete");
    setScreen("result");
  };

  const restart = () => {
    devAdapter.reset();
    setProgress({});
    setResult(null);
    setSession(null);
    setQueue(null);
    setScreen("title");
  };

  if (screen === "title") {
    const canResume = !!saved && Object.keys(saved.quests).length > 0;
    return (
      <div className="screen title-screen">
        <div className="title-card">
          <div className="logo">
            SALAMDEHA <span>QUEST</span>
          </div>
          <p className="tagline">Explore. Learn. Solve. Become Better.</p>
          <div className="title-chars">
            <img src={artUrl("boy-down-0")} alt="" />
            <img src={artUrl("imam-down-0")} alt="" />
            <img src={artUrl("guardian-down-0")} alt="" />
            <img src={artUrl("girl-down-0")} alt="" />
          </div>
          {canResume && (
            <button className="btn-primary" onClick={() => start(true)}>
              Lanjutkan Petualangan
            </button>
          )}
          <button className={canResume ? "btn-ghost" : "btn-primary"} onClick={() => start(false)}>
            Mulai Baru
          </button>
          {error && <p className="err">{error}</p>}
          <p className="dev-tag">Prototype · mode dev (tanpa server)</p>
        </div>
      </div>
    );
  }

  if (screen === "character") {
    return (
      <div className="screen">
        <div className="panel">
          <h2>Pilih Explorer-mu</h2>
          <div className="char-grid">
            {(["boy", "girl"] as Look[]).map((l) => (
              <button
                key={l}
                className={`char-card ${look === l ? "selected" : ""}`}
                onClick={() => {
                  sound.play("select");
                  setLook(l);
                }}
              >
                <img src={artUrl(`${l}-down-0`)} alt="" />
                <span>{l === "boy" ? "Explorer Putra" : "Explorer Putri"}</span>
              </button>
            ))}
          </div>
          <button
            className="btn-primary"
            onClick={() => {
              sound.play("submit");
              setScreen("map");
            }}
          >
            Pilih
          </button>
        </div>
      </div>
    );
  }

  if (!session || !queue) return null;

  if (screen === "map") {
    return (
      <WorldMap
        look={look}
        progress={progress}
        queue={queue}
        totalQuestions={session.questions.length}
        onEnter={(w) => {
          sound.play("submit");
          setWorld(w);
          setScreen(progress[w.quest.id] ? "play" : "intro");
        }}
        onSubmit={submitExam}
      />
    );
  }

  if (screen === "intro" && world) {
    const def = world.quest;
    return (
      <div className="screen">
        <div className="panel intro">
          <div className="intro-world">
            {world.emoji} {world.name}
          </div>
          <h2>{def.title}</h2>
          <p>{def.intro}</p>
          <button className="speak-btn big" onClick={() => speak(def.intro)}>
            🔊 Dengarkan
          </button>
          <ul className="howto">
            <li>{isTouch ? "Geser joystick untuk berjalan" : "W A S D / panah untuk berjalan"}</li>
            <li>{isTouch ? "Tekan ✋ untuk bicara dan mengambil benda" : "E atau Spasi untuk bicara dan mengambil benda"}</li>
            <li>Ikuti tanda ! dan panah kuning</li>
          </ul>
          <button
            className="btn-primary"
            onClick={() => {
              sound.play("submit");
              setScreen("play");
            }}
          >
            Bismillah, Mulai!
          </button>
          <button className="btn-ghost" onClick={() => setScreen("map")}>
            Kembali ke Peta
          </button>
        </div>
      </div>
    );
  }

  if (screen === "play" && world) {
    return (
      <Play
        key={world.id}
        world={world}
        look={look}
        session={session}
        queue={queue}
        initial={progress[world.quest.id]}
        onProgress={(s) => setProgress((p) => ({ ...p, [world.quest.id]: s }))}
        onExit={() => setScreen("map")}
      />
    );
  }

  if (screen === "submitting") {
    return (
      <div className="screen">
        <div className="panel">
          <h2>Mengumpulkan jawaban…</h2>
          <p>Menunggu server memeriksa dan menghitung nilai. Jangan tutup halaman.</p>
          <div className="spinner" />
        </div>
      </div>
    );
  }

  if (screen === "result" && result) {
    const xp = Object.values(progress).reduce((n, s) => n + s.xp, 0);
    return (
      <div className="screen">
        <ResultPanel result={result} xp={xp} onRestart={restart} />
      </div>
    );
  }

  return null;
}

type Overlay = { kind: "dialog"; lines: DialogLine[]; then: () => void } | { kind: "question"; q: PublicQuestion; then: () => void } | null;

function Play(props: {
  world: WorldDef;
  look: Look;
  session: ExamSession;
  queue: AnswerQueue;
  initial?: QuestState;
  onProgress: (s: QuestState) => void;
  onExit: () => void;
}) {
  const { world, look, session, queue, initial, onProgress, onExit } = props;
  const ctx = useMemo<GameContext>(() => {
    const stick: VirtualStick = { x: 0, y: 0 };
    return { bridge: createBridge(), store: new QuestStore(world.quest, initial), look, stick, scene: world.scene };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { bridge, store } = ctx;

  const state = useSyncExternalStore(store.subscribe, store.get);
  const [, force] = useState(0);
  useEffect(() => queue.subscribe(() => force((n) => n + 1)), [queue]);

  const [overlay, setOverlay] = useState<Overlay>(null);
  const [focusLabel, setFocusLabel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [celebrated, setCelebrated] = useState(!!initial?.finished);

  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;
  useEffect(() => progressRef.current(state), [state]);

  const done = state.finished && !overlay;
  useEffect(() => {
    if (done && !celebrated) {
      setCelebrated(true);
      sound.play("complete");
    }
  }, [done, celebrated]);

  useEffect(() => {
    bridge.toGame.emit(overlay || done ? "game:pause" : "game:resume");
  }, [overlay, done, bridge]);

  const flash = useCallback((t: string) => {
    setToast(t);
    window.setTimeout(() => setToast((cur) => (cur === t ? null : cur)), 1800);
  }, []);

  const questQuestions = session.questions.filter((q) => q.quest_id === world.quest.id);

  useEffect(() => {
    const offFocus = bridge.toReact.on("focus:changed", ({ label }) => setFocusLabel(label));
    const offInteract = bridge.toReact.on("interact", ({ targetId }) => {
      const enc = store.interact(targetId);
      if (!enc) return;
      if (enc.kind === "pickup") {
        sound.play("pickup");
        const p = store.collectProgress();
        const noun = store.def.collect_noun ?? "Benda";
        flash(p ? `${noun} terkumpul ${p.have}/${p.need}` : `Semua ${noun.toLowerCase()} terkumpul! ✔`);
        return;
      }
      sound.play("talk");
      if (enc.kind === "idle") {
        setOverlay({ kind: "dialog", lines: [enc.line], then: () => setOverlay(null) });
        return;
      }
      const finish = () => {
        setOverlay(null);
        store.finishEncounter(enc.stepId);
        sound.play("step");
        flash(`+${store.def.xp_per_step} XP`);
      };
      const showAfter = () => (enc.after.length ? setOverlay({ kind: "dialog", lines: enc.after, then: finish }) : finish());
      const q = enc.question ? session.questions.find((x) => x.id === enc.question) : undefined;
      const ask = () => {
        if (!q || queue.locked.has(q.id)) return showAfter();
        setOverlay({ kind: "question", q, then: showAfter });
      };
      if (enc.dialog.length) setOverlay({ kind: "dialog", lines: enc.dialog, then: ask });
      else ask();
    });
    return () => {
      offFocus();
      offInteract();
    };
  }, [bridge, store, session, queue, flash]);

  const step = store.currentStep();

  return (
    <div className="play">
      <GameContainer ctx={ctx} />
      <Hud
        title={store.def.title}
        objective={state.finished ? "Misi selesai!" : (step?.objective ?? "")}
        step={state.stepIndex}
        steps={store.def.steps.length}
        xp={state.xp}
        collect={store.collectProgress()}
        save={queue.status}
        pending={queue.pending}
        onMap={onExit}
      />
      {isTouch && !overlay && !done && <TouchControls stick={ctx.stick} actionLabel={focusLabel} onAction={() => bridge.toGame.emit("input:action")} />}
      {toast && <Toast text={toast} />}
      {overlay?.kind === "dialog" && (
        <DialogBox
          key={overlay.lines[0].text}
          lines={overlay.lines}
          speakerName={(id) => store.speakerName(id)}
          speakerLook={(id) => store.speakerLook(id)}
          onDone={overlay.then}
        />
      )}
      {overlay?.kind === "question" && (
        <QuestionPanel
          key={overlay.q.id}
          q={overlay.q}
          index={questQuestions.findIndex((x) => x.id === overlay.q.id) + 1}
          total={questQuestions.length}
          onSubmit={(value) => {
            sound.play("submit");
            queue.enqueue(overlay.q.id, { selected: value });
            overlay.then();
          }}
        />
      )}
      {done && <QuestComplete world={world} xp={state.xp} answered={questQuestions.filter((q) => queue.locked.has(q.id)).length} total={questQuestions.length} onMap={onExit} />}
      <MuteButton />
    </div>
  );
}

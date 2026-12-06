import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LEVEL_INFO, WORLDS, gradeProfile, questsFor, type PackageDef } from "./content/catalog";
import { createBridge, type VirtualStick } from "./game/bridge";
import type { GameContext } from "./game/context";
import { artUrl } from "./game/art/manifest";
import { QuestStore, type DialogLine, type QuestDef, type QuestState } from "./state/quest";
import type { LocalDevExamAdapter } from "./exam/LocalDevExamAdapter";
import { SupabaseExamAdapter, type JoinedExam } from "./exam/SupabaseExamAdapter";
import { AnswerQueue } from "./exam/AnswerQueue";
import type { ExamAdapter, ExamResult, ExamSession, Level, PublicQuestion } from "./exam/types";
import { GameContainer } from "./components/GameContainer";
import { TouchControls } from "./components/TouchControls";
import { DialogBox, Hud, MuteButton, QuestComplete, QuestionPanel, ResultPanel, Toast, speak } from "./components/Overlays";
import { ExamSelect, LevelMap, progressKey } from "./components/WorldMap";
import { StudentHomeScreen, StudentLogin } from "./components/JoinScreen";
import { sound } from "./audio/sound";
import { PRACTICE_PACKAGES, practice, type Feedback } from "./exam/PracticeAdapter";
import { FeedbackPanel } from "./components/Overlays";

/**
 * Mode "supabase": ujian nyata lewat RPC salamdeha.org (soal & nilai di server).
 * Mode "dev": paket & kunci lokal, tanpa server. Ditentukan saat build (VITE_QUEST_MODE),
 * sehingga di build produksi kode & soal mode dev tidak ikut ter-bundle.
 */
const REMOTE_MODE = import.meta.env.VITE_QUEST_MODE === "supabase";
const remote: SupabaseExamAdapter | null =
  REMOTE_MODE && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
    ? new SupabaseExamAdapter(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
    : null;

const PROGRESS_KEY = "sq-dev-progress";
const PRACTICE_PROGRESS_KEY = "sq-latihan-progress";

type Look = "boy" | "girl";
type Screen = "title" | "join" | "home" | "practice" | "character" | "exams" | "levels" | "intro" | "play" | "submitting" | "result";
type Progress = Record<string, QuestState>;

interface Saved {
  look: Look;
  grade: number;
  progress: Progress;
}

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    return v && v.progress ? (v as Saved) : null;
  } catch {
    return null;
  }
}

/** Sisa waktu yang ramah anak: "1 hari 3 jam", "1:05:09", "12:05". */
export function formatLeft(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(t / 86400);
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  if (d > 0) return `${d} hari ${h} jam`;
  const mmss = `${String(m).padStart(h ? 2 : 1, "0")}:${String(sec).padStart(2, "0")}`;
  return h ? `${h}:${mmss}` : mmss;
}

const isTouch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

const withRetry = async <T,>(fn: () => Promise<T>, tries = 4): Promise<T> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= tries || (e as { permanent?: boolean }).permanent) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
};

interface Active {
  pkg: PackageDef;
  session: ExamSession;
  queue: AnswerQueue;
  adapter: ExamAdapter;
  /** Mode latihan (lapis luar, tanpa login): umpan balik langsung, nilai hanya di perangkat. */
  practice: boolean;
}

export default function App() {
  const [saved] = useState(loadSaved);
  const [screen, setScreen] = useState<Screen>("title");
  const [look, setLook] = useState<Look>(saved?.look ?? "boy");
  const [grade, setGrade] = useState(saved?.grade ?? 4);
  const [progress, setProgress] = useState<Progress>({});
  const [results, setResults] = useState<Record<string, ExamResult>>({});
  const [active, setActive] = useState<Active | null>(null);
  const [level, setLevel] = useState<Level>("mudah");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dev, setDev] = useState<{ adapter: LocalDevExamAdapter; packages: PackageDef[] } | null>(null);
  const [studentName, setStudentName] = useState<string | null>(null);
  /** Batas waktu ruang ujian (ms epoch) untuk ujian sungguhan; null = tanpa batas. */
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [timeUp, setTimeUp] = useState(false);
  const autoSubmitting = useRef(false);

  // Mode dev: muat paket & adapter lokal. Cabang ini dihapus saat build mode supabase.
  useEffect(() => {
    if (import.meta.env.VITE_QUEST_MODE !== "supabase") {
      void import("./exam/dev").then((m) => setDev({ adapter: m.devAdapter, packages: m.devPackages }));
    }
  }, []);
  const adapter: ExamAdapter | null = remote ?? dev?.adapter ?? null;

  useEffect(() => {
    if (screen === "title" || REMOTE_MODE) return;
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ look, grade, progress }));
    } catch {
      /* abaikan */
    }
  }, [look, grade, progress, screen]);

  // Progres latihan selalu disimpan di perangkat (semua mode).
  useEffect(() => {
    const lat = Object.fromEntries(Object.entries(progress).filter(([k]) => k.startsWith("lat-")));
    if (!Object.keys(lat).length) return;
    try {
      localStorage.setItem(PRACTICE_PROGRESS_KEY, JSON.stringify(lat));
    } catch {
      /* abaikan */
    }
  }, [progress]);

  // Mode supabase: progres permainan disimpan ke server (bisa lanjut di perangkat lain).
  useEffect(() => {
    if (!remote || !active || active.practice || active.session.status !== "in_progress") return;
    const prefix = `${active.pkg.package_id}:`;
    const mine = Object.fromEntries(Object.entries(progress).filter(([k]) => k.startsWith(prefix)));
    if (!Object.keys(mine).length) return;
    const id = window.setTimeout(() => void remote.saveProgress(mine).catch(() => undefined), 800);
    return () => window.clearTimeout(id);
  }, [progress, active]);

  const queueFor = (s: ExamSession, ad: ExamAdapter = adapter!) => {
    const q = new AnswerQueue(ad, s.session_id);
    for (const id of Object.keys(s.saved_answers)) {
      q.confirmed.add(id);
      q.locked.add(id);
    }
    return q;
  };

  const afterJoin = (j: JoinedExam, fresh: boolean) => {
    setStudentName(j.student.name);
    setProgress(j.progress);
    setActive({ pkg: j.pkg, session: j.session, queue: queueFor(j.session, remote!), adapter: remote!, practice: false });
    setDeadline(j.session.closes_at ? new Date(j.session.closes_at).getTime() : null);
    setTimeUp(false);
    autoSubmitting.current = false;
    if (j.session.status === "graded" && j.result) {
      setResults({ [j.pkg.package_id]: j.result });
      setScreen("result");
    } else setScreen(fresh && !Object.keys(j.progress).length ? "character" : "levels");
  };

  const begin = async (resume: boolean) => {
    sound.unlock();
    sound.play("select");
    setError(null);
    if (remote) {
      // Siswa yang sudah login langsung ke berandanya (daftar ujian).
      return setScreen(remote.isStudentLoggedIn() ? "home" : "join");
    }
    if (resume && saved) {
      setProgress(saved.progress);
      setLook(saved.look);
      setGrade(saved.grade);
      setScreen("exams");
    } else {
      dev?.adapter.reset();
      setProgress({});
      setResults({});
      setScreen("character");
    }
  };

  const openPackage = async (pkg: PackageDef) => {
    if (!adapter) return;
    sound.play("submit");
    setError(null);
    setBusy(true);
    try {
      const s = await withRetry(() => adapter.start(pkg.package_id));
      setActive({ pkg, session: s, queue: queueFor(s, adapter), adapter, practice: false });
      if (s.status === "graded") {
        const r = await withRetry(() => adapter.finalize(s.session_id));
        setResults((x) => ({ ...x, [pkg.package_id]: r }));
        setScreen("result");
      } else setScreen("levels");
    } catch (e) {
      sound.play("error");
      setError(e instanceof Error ? e.message : "Gagal membuka ujian. Coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  const openPractice = async (pkg: PackageDef) => {
    sound.play("submit");
    // Latihan yang sudah selesai dimulai ulang dari awal.
    if (practice.isGraded(pkg.package_id)) {
      practice.reset(pkg.package_id);
      setProgress((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith(`${pkg.package_id}:`))));
    }
    const s = await practice.start(pkg.package_id);
    setActive({ pkg, session: s, queue: queueFor(s, practice), adapter: practice, practice: true });
    setScreen("levels");
  };

  const enterPractice = () => {
    sound.unlock();
    sound.play("select");
    try {
      const raw = localStorage.getItem(PRACTICE_PROGRESS_KEY);
      if (raw) setProgress((p) => ({ ...JSON.parse(raw), ...p }));
    } catch {
      /* abaikan */
    }
    setScreen("practice");
  };

  const submitExam = async () => {
    if (!active) return;
    setDeadline(null);
    const adapter = active.adapter;
    setScreen("submitting");
    await active.queue.drain();
    if (remote && !active.practice) {
      const mine = Object.fromEntries(Object.entries(progress).filter(([k]) => k.startsWith(`${active.pkg.package_id}:`)));
      await remote.saveProgress(mine).catch(() => undefined);
    }
    const r = await withRetry(() => adapter.finalize(active.session.session_id), 50);
    setResults((x) => ({ ...x, [active.pkg.package_id]: r }));
    sound.play("complete");
    setScreen("result");
  };

  // Hitung mundur ujian sungguhan; saat waktu habis jawaban dikumpulkan otomatis.
  const timed = !!remote && !!active && !active.practice && deadline !== null && (screen === "levels" || screen === "intro" || screen === "play");
  useEffect(() => {
    if (!timed) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timed]);
  // Guru bisa menambah waktu / menutup ujian: perbarui batas waktu dari server tiap menit.
  useEffect(() => {
    if (!timed || !remote) return;
    const id = window.setInterval(() => {
      void remote
        .deadline()
        .then((d) => (d.status === "graded" ? setDeadline(0) : setDeadline(new Date(d.closes_at).getTime())))
        .catch(() => undefined);
    }, 60_000);
    return () => window.clearInterval(id);
  }, [timed]);
  useEffect(() => {
    if (!timed || deadline === null || now < deadline || autoSubmitting.current || !remote) return;
    autoSubmitting.current = true;
    // Pastikan dulu ke server: mungkin guru baru saja menambah waktu.
    void remote
      .deadline()
      .catch(() => null)
      .then((d) => {
        const fresh = d && d.status !== "graded" ? new Date(d.closes_at).getTime() : 0;
        if (fresh > Date.now() + 5000) {
          autoSubmitting.current = false;
          setDeadline(fresh);
          return;
        }
        setTimeUp(true);
        void submitExam();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, now, deadline]);
  const timeLeft = timed && deadline ? formatLeft(deadline - now) : null;
  const timeLow = timed && deadline !== null && deadline - now <= 5 * 60_000;

  const onProgress = useCallback((key: string, s: QuestState) => setProgress((p) => ({ ...p, [key]: s })), []);

  if (screen === "title") {
    const canResume = remote ? false : !!saved && Object.keys(saved.progress).length > 0;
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
            <button className="btn-primary" disabled={busy} onClick={() => begin(true)}>
              {remote ? "Lanjutkan Ujian" : "Lanjutkan Petualangan"}
            </button>
          )}
          <button className={canResume ? "btn-ghost" : "btn-primary"} disabled={busy || (!remote && !dev)} onClick={() => begin(false)}>
            {remote ? (remote.isStudentLoggedIn() ? "Lanjutkan" : "Masuk") : "Mulai Baru"}
          </button>
          <button className="btn-ghost btn-practice" onClick={enterPractice}>
            🎮 Latihan Soal (tanpa login)
          </button>
          {error && <p className="err">{error}</p>}
          <p className="dev-tag">{remote ? "Terhubung ke server Salamdeha" : REMOTE_MODE ? "Konfigurasi server belum diisi" : "Prototype · mode dev (tanpa server)"}</p>
        </div>
      </div>
    );
  }

  if (screen === "join" && remote) {
    return <StudentLogin remote={remote} onLoggedIn={() => setScreen("home")} onBack={() => setScreen("title")} />;
  }

  if (screen === "home" && remote) {
    return (
      <StudentHomeScreen
        remote={remote}
        onJoined={(j) => afterJoin(j, true)}
        onLogout={() => {
          remote.studentLogout();
          setActive(null);
          setScreen("title");
        }}
      />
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
              setScreen(remote ? "levels" : "exams");
            }}
          >
            Pilih
          </button>
        </div>
      </div>
    );
  }

  if (screen === "practice") {
    return (
      <ExamSelect
        heading="Latihan Soal"
        subheading="Soal latihan dari kisi-kisi UAS. Langsung tahu benar atau salah, nilai tidak dikirim ke sekolah."
        packages={PRACTICE_PACKAGES}
        grade={grade}
        onGrade={setGrade}
        progress={progress}
        results={{}}
        onOpen={openPractice}
        onBack={() => setScreen("title")}
      />
    );
  }

  if (screen === "exams") {
    return (
      <>
        <ExamSelect packages={dev?.packages ?? []} grade={grade} onGrade={setGrade} progress={progress} results={results} onOpen={openPackage} />
        {(busy || error) && (
          <div className="modal-wrap">
            <div className="panel">
              {busy ? (
                <>
                  <h2>Membuka ujian…</h2>
                  <div className="spinner" />
                </>
              ) : (
                <>
                  <p className="err">{error}</p>
                  <button className="btn-primary" onClick={() => setError(null)}>
                    Tutup
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </>
    );
  }

  if (!active) return null;
  const { pkg } = active;
  const levelEntry = questsFor(pkg).find((l) => l.level === level)!;
  const levelQuest = levelEntry.quest;

  if (screen === "levels") {
    return (
      <LevelMap
        pkg={pkg}
        look={look}
        progress={progress}
        queue={active.queue}
        onEnter={(lv) => {
          sound.play("submit");
          setLevel(lv);
          setScreen(progress[progressKey(pkg.package_id, lv)] ? "play" : "intro");
        }}
        onSubmit={submitExam}
        timeLeft={timeLeft}
        onBack={active.practice ? () => setScreen("practice") : remote ? undefined : () => setScreen("exams")}
      />
    );
  }

  if (screen === "intro") {
    const info = LEVEL_INFO[level];
    const world = levelEntry.world;
    return (
      <div className="screen">
        <div className="panel intro">
          <div className="intro-world">
            {world.emoji} {world.name} · {pkg.title} Kelas {pkg.grade}
          </div>
          <div className={`intro-level lv-${level}`}>
            {info.stars} Level {info.name}
          </div>
          <h2>{levelQuest.title}</h2>
          <p>{levelQuest.intro}</p>
          <button className="speak-btn big" onClick={() => speak(levelQuest.intro)}>
            🔊 Dengarkan
          </button>
          <ul className="howto">
            <li>{isTouch ? "Geser joystick untuk berjalan" : "W A S D / panah untuk berjalan"}</li>
            <li>{isTouch ? "Tekan ✋ untuk bicara dan mengambil benda" : "E atau Spasi untuk bicara dan mengambil benda"}</li>
            {levelQuest.guide !== false && <li>Ikuti tanda ! dan panah kuning</li>}
            {levelQuest.howto?.map((h) => (
              <li key={h} className="howto-hard">
                {h}
              </li>
            ))}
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
          <button className="btn-ghost" onClick={() => setScreen("levels")}>
            Kembali ke Peta Level
          </button>
        </div>
      </div>
    );
  }

  if (screen === "play") {
    const key = progressKey(pkg.package_id, level);
    return (
      <Play
        key={key}
        pkg={pkg}
        level={level}
        quest={levelQuest}
        look={look}
        session={active.session}
        queue={active.queue}
        initial={progress[key]}
        checker={active.practice ? (qid, value) => practice.check(pkg.package_id, qid, { selected: value }) : undefined}
        onProgress={(s) => onProgress(key, s)}
        onExit={() => setScreen("levels")}
        timeLeft={timeLeft}
        timeLow={timeLow}
      />
    );
  }

  if (screen === "submitting") {
    return (
      <div className="screen">
        <div className="panel">
          {timeUp && <h2>⏰ Waktu habis!</h2>}
          <h2>Mengumpulkan jawaban…</h2>
          <p>Menunggu server memeriksa dan menghitung nilai. Jangan tutup halaman.</p>
          <div className="spinner" />
        </div>
      </div>
    );
  }

  const result = results[pkg.package_id];
  if (screen === "result" && result) {
    const xp = pkg.levels.reduce((n, l) => n + (progress[progressKey(pkg.package_id, l.level)]?.xp ?? 0), 0);
    return (
      <div className="screen">
        {timeUp && <p className="map-timer">⏰ Waktu ujian habis, jawabanmu sudah dikumpulkan otomatis.</p>}
        <ResultPanel
          result={result}
          xp={xp}
          title={`${pkg.title} Kelas ${pkg.grade}`}
          studentName={studentName}
          backLabel={active.practice ? "Kembali ke Daftar Latihan" : remote ? "Selesai" : "Kembali ke Daftar Ujian"}
          onBack={() => {
            if (active.practice) {
              setActive(null);
              setScreen("practice");
            } else if (remote) {
              remote.forget();
              setActive(null);
              setScreen("home");
            } else setScreen("exams");
          }}
        />
      </div>
    );
  }

  return null;
}

type Overlay =
  | { kind: "dialog"; lines: DialogLine[]; then: () => void }
  | { kind: "question"; q: PublicQuestion; then: () => void }
  | { kind: "feedback"; q: PublicQuestion; fb: Feedback; then: () => void }
  | null;

function Play(props: {
  pkg: PackageDef;
  level: Level;
  quest: QuestDef;
  look: Look;
  session: ExamSession;
  queue: AnswerQueue;
  initial?: QuestState;
  /** Mode latihan: periksa jawaban langsung untuk umpan balik. */
  checker?: (questionId: string, value: string | string[]) => Feedback;
  onProgress: (s: QuestState) => void;
  onExit: () => void;
  timeLeft?: string | null;
  timeLow?: boolean;
}) {
  const { pkg, level, quest, look, session, queue, initial, checker, onProgress, onExit, timeLeft, timeLow } = props;
  const profile = gradeProfile(pkg.grade);
  const ctx = useMemo<GameContext>(() => {
    const stick: VirtualStick = { x: 0, y: 0 };
    const count = session.questions.filter((q) => q.level === level).length;
    return { bridge: createBridge(), store: new QuestStore(quest, initial, count), look, stick, scene: WORLDS[quest.world].scene };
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
  const [hearts, setHearts] = useState<{ hearts: number; max: number } | null>(null);
  const hasPuzzles = quest.steps.some((s) => s.kind === "puzzle");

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

  /** Soal level ini, dalam urutan yang ditetapkan server; slot ke-i = soal ke-i. */
  const levelQuestions = useMemo(() => session.questions.filter((q) => q.level === level), [session, level]);

  useEffect(() => {
    const offFocus = bridge.toReact.on("focus:changed", ({ label }) => setFocusLabel(label));
    const offHearts = bridge.toReact.on("hearts", (h) => setHearts(h));
    const offPuzzle = bridge.toReact.on("puzzle:solved", ({ id }) => {
      const before = store.get().stepIndex;
      store.solvePuzzle(id);
      if (store.get().stepIndex > before) {
        sound.play("step");
        flash(`Gerbang terbuka! +${store.def.xp_per_step} XP`);
      } else flash("Gerbang terbuka!");
    });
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
      const slots = levelQuestions.slice(enc.slotStart, enc.slotStart + enc.slotCount);
      const askNext = () => {
        const q = slots.find((x) => !queue.locked.has(x.id));
        if (!q) return showAfter();
        setOverlay({ kind: "question", q, then: askNext });
      };
      if (enc.dialog.length) setOverlay({ kind: "dialog", lines: enc.dialog, then: askNext });
      else askNext();
    });
    return () => {
      offFocus();
      offInteract();
      offHearts();
      offPuzzle();
    };
  }, [bridge, store, levelQuestions, queue, flash]);

  const step = store.currentStep();
  const info = LEVEL_INFO[level];

  return (
    <div className="play">
      <GameContainer ctx={ctx} />
      <Hud
        title={`${pkg.title} · ${info.stars} ${info.name}`}
        objective={state.finished ? "Level selesai!" : (step?.objective ?? "")}
        step={state.stepIndex}
        steps={store.def.steps.length}
        xp={state.xp}
        collect={store.collectProgress()}
        save={queue.status}
        pending={queue.pending}
        onMap={onExit}
        timeLeft={timeLeft}
        timeLow={timeLow}
      />
      {(hearts || hasPuzzles) && !done && (
        <div className="play-tools">
          {hearts && (
            <div className="hearts" aria-label={`Nyawa ${hearts.hearts} dari ${hearts.max}`}>
              {Array.from({ length: hearts.max }, (_, i) => (
                <span key={i} className={i < hearts.hearts ? "" : "lost"}>
                  ❤️
                </span>
              ))}
            </div>
          )}
          {hasPuzzles && (
            <button className="reset-btn" onClick={() => bridge.toGame.emit("puzzle:reset")}>
              ↺ Ulang teka-teki
            </button>
          )}
        </div>
      )}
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
          index={levelQuestions.findIndex((x) => x.id === overlay.q.id) + 1}
          total={levelQuestions.length}
          subjectLabel={pkg.subject_label}
          levelLabel={`${info.stars} ${info.name}`}
          autoRead={profile.autoRead}
          large={profile.large}
          onSubmit={(value) => {
            sound.play("submit");
            queue.enqueue(overlay.q.id, { selected: value });
            if (checker) {
              const fb = checker(overlay.q.id, value);
              sound.play(fb.correct ? "pickup" : "error");
              setOverlay({ kind: "feedback", q: overlay.q, fb, then: overlay.then });
            } else overlay.then();
          }}
        />
      )}
      {overlay?.kind === "feedback" && <FeedbackPanel fb={overlay.fb} onNext={overlay.then} />}
      {done && (
        <QuestComplete
          level={level}
          questTitle={quest.title}
          xp={state.xp}
          answered={levelQuestions.filter((q) => queue.locked.has(q.id)).length}
          total={levelQuestions.length}
          onMap={onExit}
        />
      )}
      <MuteButton />
    </div>
  );
}

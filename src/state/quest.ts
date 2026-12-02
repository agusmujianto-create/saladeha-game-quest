/**
 * Mesin quest + store. Satu sumber kebenaran progres permainan.
 * Phaser dan React sama-sama membaca dari sini (tidak ada state ganda).
 */

export interface DialogLine {
  speaker: string;
  text: string;
}

export interface NpcDef {
  id: string;
  name: string;
  look: string;
  x: number;
  y: number;
}

export interface ObjectDef {
  id: string;
  kind: string;
  label: string;
  x: number;
  y: number;
  collect?: string;
}

export interface StepDef {
  id: string;
  kind: "talk" | "interact" | "collect" | "puzzle";
  /** Untuk kind "puzzle": id teka-teki di scene (mis. "a"). */
  puzzle?: string;
  target?: string;
  collect?: string;
  count?: number;
  objective: string;
  dialog?: DialogLine[];
  /** Jumlah slot tantangan di langkah ini; soalnya diisi dari paket ujian. */
  ask?: number;
  after?: DialogLine[];
  effect?: string;
}

export interface QuestDef {
  id: string;
  /** Dunia tempat misi ini dimainkan (id di catalog WORLDS). */
  world: string;
  title: string;
  /** Kata benda yang dikumpulkan, untuk teks progres (mis. "Sampah"). */
  collect_noun?: string;
  /** Efek dunia yang sudah aktif sejak awal (mis. sungai sudah jernih di level HOTS). */
  base_effects?: string[];
  /** Panah kuning penunjuk arah (default true). Dimatikan di level lebih sulit. */
  guide?: boolean;
  /** Penjelasan mekanik khusus level ini, tampil di layar intro. */
  howto?: string[];
  /** Bahaya yang bergerak (mis. kawanan lebah berpatroli). */
  hazards?: HazardDef[];
  intro: string;
  xp_per_step: number;
  xp_completion_bonus: number;
  npcs: NpcDef[];
  objects: ObjectDef[];
  steps: StepDef[];
  idle: Record<string, string>;
}

export interface HazardDef {
  kind: "bees";
  /** Titik patroli (px), dilalui bolak-balik. */
  path: Array<[number, number]>;
  /** Kecepatan px/detik. */
  speed: number;
}

export interface QuestState {
  stepIndex: number;
  collected: string[];
  xp: number;
  /** Efek dunia yang sudah terjadi, mis. "river:clean". */
  effects: string[];
  finished: boolean;
}

/** Apa yang harus ditampilkan React setelah pemain berinteraksi. */
export type Encounter =
  | { kind: "idle"; line: DialogLine }
  | { kind: "pickup"; objectId: string; label: string }
  | { kind: "step"; stepId: string; dialog: DialogLine[]; slotStart: number; slotCount: number; after: DialogLine[] };

type Listener = (s: QuestState) => void;

/** Bagi `total` soal ke langkah yang bertanya. Tanpa `total`, pakai nilai `ask` di misi. */
export function planSlots(steps: StepDef[], total?: number): number[] {
  const asking = steps.map((s, i) => ((s.ask ?? 0) > 0 ? i : -1)).filter((i) => i >= 0);
  if (total === undefined || !asking.length) return steps.map((s) => s.ask ?? 0);
  const plan = steps.map(() => 0);
  const base = Math.floor(total / asking.length);
  let rest = total - base * asking.length;
  for (const i of asking) {
    plan[i] = base + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
  }
  return plan;
}

export class QuestStore {
  private state: QuestState;
  private listeners = new Set<Listener>();
  readonly def: QuestDef;
  /** Jumlah soal yang ditanyakan di tiap langkah (indeks = langkah). */
  private plan: number[];

  /**
   * @param questionCount jumlah soal level ini dari paket. Bila diisi, soal dibagi
   *   rata ke langkah-langkah bertanya (ask > 0), sisa ke langkah awal — sehingga
   *   misi yang sama bisa dipakai paket 4/4/3 maupun 10/10/5.
   */
  constructor(def: QuestDef, initial?: Partial<QuestState>, questionCount?: number) {
    this.def = def;
    this.plan = planSlots(def.steps, questionCount);
    const base = def.base_effects ?? [];
    this.state = { stepIndex: 0, collected: [], xp: 0, effects: [...base], finished: false, ...initial };
    for (const e of base) if (!this.state.effects.includes(e)) this.state.effects = [...this.state.effects, e];
  }

  get = (): QuestState => this.state;

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(patch: Partial<QuestState>) {
    this.state = { ...this.state, ...patch };
    for (const l of [...this.listeners]) l(this.state);
  }

  currentStep(): StepDef | undefined {
    return this.def.steps[this.state.stepIndex];
  }

  /** Target yang sedang dicari (untuk penanda "!" di peta). */
  currentTargets(): string[] {
    const step = this.currentStep();
    if (!step || this.state.finished) return [];
    if (step.kind === "collect") {
      return this.def.objects.filter((o) => o.collect === step.collect && !this.state.collected.includes(o.id)).map((o) => o.id);
    }
    return step.target ? [step.target] : [];
  }

  collectProgress(): { have: number; need: number } | null {
    const step = this.currentStep();
    if (!step || step.kind !== "collect") return null;
    const have = this.def.objects.filter((o) => o.collect === step.collect && this.state.collected.includes(o.id)).length;
    return { have, need: step.count ?? 1 };
  }

  /** Dipanggil saat pemain menekan aksi pada targetId. Tidak mengubah state kecuali pickup. */
  interact(targetId: string): Encounter | null {
    const step = this.currentStep();
    const obj = this.def.objects.find((o) => o.id === targetId);

    if (obj?.collect) {
      if (this.state.collected.includes(obj.id)) return null;
      if (step?.kind === "collect" && step.collect === obj.collect) {
        const collected = [...this.state.collected, obj.id];
        this.set({ collected });
        const prog = this.collectProgress();
        if (prog && prog.have >= prog.need) this.completeStep(step);
        return { kind: "pickup", objectId: obj.id, label: obj.label };
      }
      return { kind: "idle", line: { speaker: "narrator", text: this.def.idle[obj.collect] ?? "Belum saatnya mengambil benda ini." } };
    }

    if (step && !this.state.finished && step.kind !== "collect" && step.target === targetId) {
      return { kind: "step", stepId: step.id, dialog: step.dialog ?? [], slotStart: this.slotStart(this.state.stepIndex), slotCount: this.plan[this.state.stepIndex] ?? 0, after: step.after ?? [] };
    }

    const idle = this.def.idle[targetId];
    if (idle) {
      const speaker = this.def.npcs.some((n) => n.id === targetId) ? targetId : "narrator";
      return { kind: "idle", line: { speaker, text: idle } };
    }
    return null;
  }

  /**
   * Teka-teki diselesaikan di scene. Efek "puzzle:<id>" selalu dicatat (gerbang tetap
   * terbuka saat sesi dipulihkan); langkahnya selesai bila memang sedang/akan dikerjakan.
   */
  solvePuzzle(id: string): void {
    const effect = `puzzle:${id}`;
    if (!this.state.effects.includes(effect)) this.set({ effects: [...this.state.effects, effect] });
    const step = this.currentStep();
    if (step?.kind === "puzzle" && step.puzzle === id && !this.state.finished) this.completeStep(step);
  }

  /** Dipanggil React setelah dialog + soal (jika ada) pada langkah ini selesai. */
  finishEncounter(stepId: string): void {
    const step = this.currentStep();
    if (!step || step.id !== stepId) return;
    this.completeStep(step);
  }

  private completeStep(step: StepDef) {
    let nextIndex = this.state.stepIndex + 1;
    let bonusSteps = 0;
    // Teka-teki yang sudah terpecahkan lebih awal langsung dianggap selesai.
    while (this.def.steps[nextIndex]?.kind === "puzzle" && this.state.effects.includes(`puzzle:${this.def.steps[nextIndex].puzzle}`)) {
      nextIndex++;
      bonusSteps++;
    }
    const finished = nextIndex >= this.def.steps.length;
    this.set({
      stepIndex: nextIndex,
      xp: this.state.xp + this.def.xp_per_step * (1 + bonusSteps) + (finished ? this.def.xp_completion_bonus : 0),
      effects: step.effect && !this.state.effects.includes(step.effect) ? [...this.state.effects, step.effect] : this.state.effects,
      finished,
    });
  }

  /** Indeks slot pertama milik langkah ke-i (urutan soal dalam level). */
  slotStart(stepIndex: number): number {
    return this.plan.slice(0, stepIndex).reduce((n, k) => n + k, 0);
  }

  totalSlots(): number {
    return this.slotStart(this.def.steps.length);
  }

  speakerLook(id: string): string | null {
    return this.def.npcs.find((n) => n.id === id)?.look ?? null;
  }

  speakerName(id: string): string {
    if (id === "narrator") return "";
    return this.def.npcs.find((n) => n.id === id)?.name ?? id;
  }
}

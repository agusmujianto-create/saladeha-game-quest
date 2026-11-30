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
  kind: "talk" | "interact" | "collect";
  target?: string;
  collect?: string;
  count?: number;
  objective: string;
  dialog?: DialogLine[];
  question?: string;
  after?: DialogLine[];
  effect?: string;
}

export interface QuestDef {
  id: string;
  title: string;
  /** Kata benda yang dikumpulkan, untuk teks progres (mis. "Sampah"). */
  collect_noun?: string;
  intro: string;
  xp_per_step: number;
  xp_completion_bonus: number;
  npcs: NpcDef[];
  objects: ObjectDef[];
  steps: StepDef[];
  idle: Record<string, string>;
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
  | { kind: "step"; stepId: string; dialog: DialogLine[]; question?: string; after: DialogLine[] };

type Listener = (s: QuestState) => void;

export class QuestStore {
  private state: QuestState;
  private listeners = new Set<Listener>();
  readonly def: QuestDef;

  constructor(def: QuestDef, initial?: Partial<QuestState>) {
    this.def = def;
    this.state = { stepIndex: 0, collected: [], xp: 0, effects: [], finished: false, ...initial };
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
      return { kind: "step", stepId: step.id, dialog: step.dialog ?? [], question: step.question, after: step.after ?? [] };
    }

    const idle = this.def.idle[targetId];
    if (idle) {
      const speaker = this.def.npcs.some((n) => n.id === targetId) ? targetId : "narrator";
      return { kind: "idle", line: { speaker, text: idle } };
    }
    return null;
  }

  /** Dipanggil React setelah dialog + soal (jika ada) pada langkah ini selesai. */
  finishEncounter(stepId: string): void {
    const step = this.currentStep();
    if (!step || step.id !== stepId) return;
    this.completeStep(step);
  }

  private completeStep(step: StepDef) {
    const nextIndex = this.state.stepIndex + 1;
    const finished = nextIndex >= this.def.steps.length;
    this.set({
      stepIndex: nextIndex,
      xp: this.state.xp + this.def.xp_per_step + (finished ? this.def.xp_completion_bonus : 0),
      effects: step.effect && !this.state.effects.includes(step.effect) ? [...this.state.effects, step.effect] : this.state.effects,
      finished,
    });
  }

  speakerLook(id: string): string | null {
    return this.def.npcs.find((n) => n.id === id)?.look ?? null;
  }

  speakerName(id: string): string {
    if (id === "narrator") return "";
    return this.def.npcs.find((n) => n.id === id)?.name ?? id;
  }
}

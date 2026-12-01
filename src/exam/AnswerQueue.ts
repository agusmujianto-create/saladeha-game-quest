import type { AnswerPayload, ExamAdapter } from "./types";

export type SaveStatus = "idle" | "saving" | "retrying";

interface Job {
  questionId: string;
  answer: AnswerPayload;
  key: string;
  attempts: number;
}

/**
 * Antrean simpan jawaban: satu per satu, idempotency key tetap per jawaban,
 * coba ulang dengan jeda bertambah. Jawaban dianggap tersimpan HANYA
 * setelah server mengonfirmasi.
 */
export class AnswerQueue {
  private jobs: Job[] = [];
  private running = false;
  private listeners = new Set<() => void>();
  status: SaveStatus = "idle";
  confirmed = new Set<string>();
  /** Jawaban yang ditolak server secara permanen. */
  failed: Array<{ questionId: string; reason: string }> = [];
  /** Soal yang sudah dijawab di game (terkunci), terlepas dari status simpan. */
  locked = new Set<string>();

  constructor(private adapter: ExamAdapter, private sessionId: string) {}

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    for (const l of [...this.listeners]) l();
  }

  get pending() {
    return this.jobs.length;
  }

  enqueue(questionId: string, answer: AnswerPayload) {
    if (this.locked.has(questionId)) return;
    this.locked.add(questionId);
    this.jobs.push({ questionId, answer, key: `${this.sessionId}:${questionId}:${crypto.randomUUID()}`, attempts: 0 });
    this.notify();
    void this.run();
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    while (this.jobs.length) {
      const job = this.jobs[0];
      this.status = job.attempts ? "retrying" : "saving";
      this.notify();
      try {
        await this.adapter.submitAnswer(this.sessionId, job.questionId, job.answer, job.key);
        this.confirmed.add(job.questionId);
        this.jobs.shift();
      } catch (e) {
        if ((e as { permanent?: boolean }).permanent) {
          // Tidak bisa disimpan (mis. ujian sudah dikumpulkan / ruang ditutup): hentikan, laporkan.
          this.failed.push({ questionId: job.questionId, reason: (e as Error).message });
          this.jobs.shift();
          continue;
        }
        job.attempts++;
        this.status = "retrying";
        this.notify();
        await new Promise((r) => setTimeout(r, Math.min(8000, 600 * 2 ** job.attempts)));
      }
    }
    this.status = "idle";
    this.running = false;
    this.notify();
  }

  /** Menunggu semua jawaban terkonfirmasi (sebelum finalisasi). */
  drain(): Promise<void> {
    if (!this.jobs.length && !this.running) return Promise.resolve();
    return new Promise((resolve) => {
      const off = this.subscribe(() => {
        if (!this.jobs.length && !this.running) {
          off();
          resolve();
        }
      });
    });
  }
}

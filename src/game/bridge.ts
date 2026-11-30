/**
 * Kontrak event bertipe antara React dan Phaser.
 * Satu-satunya jalur komunikasi dua arah; tidak ada global window.*.
 */

export interface GameToReact {
  "scene:ready": { worldId: string };
  /** Pemain menekan tombol aksi di dekat NPC / objek. */
  interact: { targetId: string };
  /** Target terdekat yang bisa diajak interaksi berubah (null = tidak ada). */
  "focus:changed": { targetId: string | null; label: string | null };
  /** Semua lempeng teka-teki tertutup batu. */
  "puzzle:solved": { id: string };
  /** Nyawa berubah (kena bahaya / muncul ulang). */
  hearts: { hearts: number; max: number };
}

export interface ReactToGame {
  "game:pause": undefined;
  "game:resume": undefined;
  /** Tombol aksi layar sentuh. */
  "input:action": undefined;
  /** Kembalikan batu teka-teki yang belum selesai ke posisi awal. */
  "puzzle:reset": undefined;
}

type Handler<T> = (payload: T) => void;

class TypedChannel<Events extends object> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();

  on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof Events>(event: K, ...args: Events[K] extends undefined ? [] : [Events[K]]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const h of [...set]) (h as Handler<Events[K] | undefined>)(args[0]);
  }

  clear(): void {
    this.handlers.clear();
  }
}

export interface GameBridge {
  toReact: TypedChannel<GameToReact>;
  toGame: TypedChannel<ReactToGame>;
}

export function createBridge(): GameBridge {
  return { toReact: new TypedChannel<GameToReact>(), toGame: new TypedChannel<ReactToGame>() };
}

/** Vektor joystick virtual (-1..1). Ditulis React, dibaca Player tiap frame. */
export interface VirtualStick {
  x: number;
  y: number;
}

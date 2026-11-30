/**
 * Suara sintetis lewat Web Audio API: tanpa file audio, tanpa unduhan.
 * Sengaja TIDAK memakai musik instrumen; latar hanya suara alam
 * (aliran air, angin, kicau burung) agar sesuai lingkungan pesantren.
 * Bisa diganti file audio nyata nanti dengan API yang sama.
 */

export type Sfx = "blip" | "talk" | "pickup" | "select" | "submit" | "step" | "magic" | "complete" | "step-foot" | "error";
export type Ambience = "river" | "forest" | null;

const MUTE_KEY = "sq-muted";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private ambNodes: AudioNode[] = [];
  private birdTimer: number | null = null;
  private currentAmb: Ambience = null;
  private listeners = new Set<() => void>();
  muted: boolean;

  constructor() {
    let m = false;
    try {
      m = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      /* abaikan */
    }
    this.muted = m;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** Wajib dipanggil dari gestur pengguna pertama (kebijakan autoplay browser). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    } catch {
      /* abaikan */
    }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
    for (const l of [...this.listeners]) l();
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(this.master!);
    o.start(start);
    o.stop(start + dur + 0.02);
  }

  private noiseBuffer(seconds: number) {
    const c = this.ctx!;
    const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  play(name: Sfx) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case "blip":
        this.tone(660, t, 0.06, "square", 0.04);
        break;
      case "talk":
        this.tone(520 + Math.random() * 120, t, 0.05, "triangle", 0.05);
        break;
      case "select":
        this.tone(880, t, 0.08, "triangle", 0.12);
        break;
      case "pickup":
        this.tone(740, t, 0.08, "triangle", 0.16);
        this.tone(1108, t + 0.07, 0.14, "triangle", 0.16);
        break;
      case "submit":
        this.tone(523, t, 0.1, "sine", 0.18);
        this.tone(784, t + 0.08, 0.18, "sine", 0.18);
        break;
      case "step":
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, t + i * 0.08, 0.2, "triangle", 0.14));
        break;
      case "magic":
        for (let i = 0; i < 10; i++) this.tone(900 + i * 140, t + i * 0.06, 0.25, "sine", 0.08);
        break;
      case "complete":
        [523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone(f, t + i * 0.12, 0.3, "triangle", 0.16));
        break;
      case "error":
        this.tone(220, t, 0.18, "sawtooth", 0.06, 160);
        break;
      case "step-foot": {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer(0.05);
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = 700;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.05, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        src.connect(f).connect(g).connect(this.master);
        src.start(t);
        break;
      }
    }
  }

  setAmbience(kind: Ambience) {
    if (kind === this.currentAmb) return;
    this.stopAmbience();
    this.currentAmb = kind;
    if (!kind || !this.ctx || !this.master) return;
    const c = this.ctx;
    this.ambGain = c.createGain();
    this.ambGain.gain.value = 0;
    this.ambGain.gain.setTargetAtTime(1, c.currentTime, 1.2);
    this.ambGain.connect(this.master);

    // dasar: noise terfilter (air mengalir / angin di daun)
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer(4);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = kind === "river" ? "bandpass" : "lowpass";
    f.frequency.value = kind === "river" ? 900 : 420;
    f.Q.value = kind === "river" ? 0.6 : 0.3;
    const g = c.createGain();
    g.gain.value = kind === "river" ? 0.05 : 0.035;
    // gelombang pelan
    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = kind === "river" ? 0.18 : 0.09;
    lfoG.gain.value = 0.015;
    lfo.connect(lfoG).connect(g.gain);
    src.connect(f).connect(g).connect(this.ambGain);
    src.start();
    lfo.start();
    this.ambNodes = [src, lfo];

    const chirp = () => {
      if (!this.ctx || !this.ambGain || this.muted) return;
      const t = this.ctx.currentTime;
      const base = 2200 + Math.random() * 1600;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const o = this.ctx.createOscillator();
        const gg = this.ctx.createGain();
        o.type = "sine";
        const s = t + i * 0.11;
        o.frequency.setValueAtTime(base, s);
        o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.3), s + 0.07);
        gg.gain.setValueAtTime(0.0001, s);
        gg.gain.exponentialRampToValueAtTime(0.025, s + 0.01);
        gg.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
        o.connect(gg).connect(this.ambGain);
        o.start(s);
        o.stop(s + 0.1);
      }
    };
    this.birdTimer = window.setInterval(() => {
      if (Math.random() < (kind === "forest" ? 0.55 : 0.3)) chirp();
    }, 1800);
  }

  stopAmbience() {
    if (this.birdTimer) window.clearInterval(this.birdTimer);
    this.birdTimer = null;
    for (const n of this.ambNodes) {
      try {
        (n as AudioScheduledSourceNode).stop();
      } catch {
        /* sudah berhenti */
      }
    }
    this.ambNodes = [];
    this.ambGain?.disconnect();
    this.ambGain = null;
    this.currentAmb = null;
  }
}

export const sound = new SoundEngine();

import Phaser from "phaser";
import { ART_SCALE, getContext, type GameContext } from "../context";
import { Player } from "../entities/Player";
import type { QuestState } from "../../state/quest";
import { sound, type Ambience } from "../../audio/sound";

export const S = 1 / ART_SCALE;
const INTERACT_RADIUS = 86;

export interface Interactable {
  id: string;
  label: string;
  x: number;
  y: number;
  obj: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  marker: Phaser.GameObjects.Image;
}

/** RNG deterministik supaya tata letak sama di setiap perangkat. */
export function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/**
 * Dasar semua dunia: pemain, kamera, interaksi, penanda quest,
 * panah penunjuk, efek, dan sinkronisasi dengan QuestStore.
 * Subkelas hanya membangun lingkungan dan menangani efek dunia.
 */
export abstract class WorldScene extends Phaser.Scene {
  protected ctx!: GameContext;
  protected player!: Player;
  protected obstacles!: Phaser.Physics.Arcade.StaticGroup;
  protected interactables: Interactable[] = [];
  private focusId: string | null = null;
  private prompt!: Phaser.GameObjects.Container;
  private promptText!: Phaser.GameObjects.Text;
  private guide!: Phaser.GameObjects.Image;
  protected frozen = false;
  protected cleanup: Array<() => void> = [];
  private lastState!: QuestState;
  private dustTimer = 0;
  // bahaya & nyawa
  private swarms: Phaser.GameObjects.Container[] = [];
  protected hearts = 3;
  protected readonly maxHearts = 3;
  private invulnUntil = 0;

  protected abstract readonly worldW: number;
  protected abstract readonly worldH: number;
  protected abstract readonly start: { x: number; y: number };
  protected abstract readonly ambience: Ambience;
  protected abstract readonly groundColor: string;

  /** Bangun tanah, bangunan, vegetasi. Dipanggil sebelum NPC/objek dibuat. */
  protected abstract buildWorld(): void;
  /** Terapkan efek dunia ("river:clean" dll). initial = saat memulihkan sesi. */
  protected abstract onEffect(effect: string, initial: boolean): void;
  /** Hook setelah pemain dibuat (mis. collider batu teka-teki). */
  protected afterPlayer(): void {}
  /** Hook per frame untuk animasi lingkungan. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  protected tick(_dt: number): void {}

  create() {
    this.ctx = getContext(this);
    this.interactables = [];
    this.cleanup = [];
    this.frozen = false;
    this.physics.world.setBounds(0, 0, this.worldW, this.worldH);
    this.obstacles = this.physics.add.staticGroup();

    this.buildWorld();
    this.buildInteractables();

    this.player = new Player(this, this.start.x, this.start.y, this.ctx.look, this.ctx.stick);
    this.physics.add.collider(this.player.sprite, this.obstacles);
    this.afterPlayer();
    this.buildHazards();

    this.buildPrompt();
    this.guide = this.add.image(0, 0, "arrow").setScale(S * 0.9).setDepth(9000).setVisible(false);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.worldW, this.worldH);
    cam.startFollow(this.player.sprite, true, 0.12, 0.12);
    cam.setBackgroundColor(this.groundColor);
    cam.fadeIn(600, 20, 40, 30);
    this.fitZoom();
    this.scale.on("resize", this.fitZoom, this);
    this.cleanup.push(() => this.scale.off("resize", this.fitZoom, this));

    const kb = this.input.keyboard!;
    const onAction = () => this.tryInteract();
    kb.on("keydown-E", onAction);
    kb.on("keydown-SPACE", onAction);
    this.cleanup.push(() => {
      kb.off("keydown-E", onAction);
      kb.off("keydown-SPACE", onAction);
    });

    const { bridge, store } = this.ctx;
    this.cleanup.push(bridge.toGame.on("game:pause", () => (this.frozen = true)));
    // Jeda kecil: tombol E yang menutup dialog tidak langsung membuka interaksi lagi.
    this.cleanup.push(bridge.toGame.on("game:resume", () => this.time.delayedCall(180, () => (this.frozen = false))));
    this.cleanup.push(bridge.toGame.on("input:action", onAction));

    this.lastState = store.get();
    this.applyState(this.lastState, true);
    this.cleanup.push(store.subscribe((s) => this.applyState(s, false)));

    sound.setAmbience(this.ambience);
    this.cleanup.push(() => sound.setAmbience(null));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup.forEach((f) => f()));
    bridge.toReact.emit("scene:ready", { worldId: this.scene.key });
  }

  // ---------- helper dunia ----------

  private fitZoom() {
    const { width, height } = this.scale;
    // Tampilkan kira-kira 500–620 px dunia pada sisi terpendek; HP landscape tetap cukup besar.
    const short = Math.min(width, height);
    const z = Phaser.Math.Clamp(short / (short < 500 ? 500 : 620), 0.7, 1.25);
    this.cameras.main.setZoom(z);
  }

  protected block(x: number, y: number, w: number, h: number) {
    const z = this.add.zone(x, y, w, h);
    this.physics.add.existing(z, true);
    this.obstacles.add(z);
  }

  /** Gambar berjangkar tengah-bawah (kaki), y-sort otomatis. */
  protected prop(key: string, x: number, y: number, collider?: { w: number; h: number; dy?: number }) {
    const img = this.add.image(x, y, key).setOrigin(0.5, 1).setScale(S).setDepth(y);
    if (collider) this.block(x, y - collider.h / 2 - (collider.dy ?? 0), collider.w, collider.h);
    return img;
  }

  protected groundTiles(key: string, decorKey: string, seed: number, count: number) {
    const tile = this.add.tileSprite(0, 0, this.worldW * ART_SCALE, this.worldH * ART_SCALE, key).setOrigin(0).setScale(S).setDepth(-10);
    const r = rng(seed);
    const decor: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < count; i++) decor.push(this.add.image(r() * this.worldW, r() * this.worldH, decorKey).setScale(S).setDepth(-9));
    return { tile, decor };
  }

  protected path(points: Array<[number, number] | null>, width = 46, color = 0xe7cf98) {
    const g = this.add.graphics().setDepth(-8);
    g.lineStyle(width, color, 1);
    g.beginPath();
    let pen = false;
    for (const p of points) {
      if (!p) {
        pen = false;
        continue;
      }
      if (pen) g.lineTo(p[0], p[1]);
      else g.moveTo(p[0], p[1]);
      pen = true;
    }
    g.strokePath();
    return g;
  }

  /** Titik yang harus bebas pohon (NPC, objek, posisi awal). */
  protected clearPoints(): Array<readonly [number, number]> {
    return [
      ...this.ctx.store.def.npcs.map((n) => [n.x, n.y] as const),
      ...this.ctx.store.def.objects.map((o) => [o.x, o.y] as const),
      [this.start.x, this.start.y] as const,
    ];
  }

  protected butterflies(n: number, area: Phaser.Geom.Rectangle, seed: number) {
    const r = rng(seed);
    const colors = [0xf7c843, 0xe5788f, 0x7fc8ec, 0xffffff];
    for (let i = 0; i < n; i++) {
      const g = this.add.graphics().setDepth(7000);
      const c = colors[i % colors.length];
      g.fillStyle(c, 1);
      g.lineStyle(1.5, 0x2b2b3a, 1);
      g.fillEllipse(-4, 0, 7, 9);
      g.fillEllipse(4, 0, 7, 9);
      g.strokeEllipse(-4, 0, 7, 9);
      g.strokeEllipse(4, 0, 7, 9);
      g.setPosition(area.x + r() * area.width, area.y + r() * area.height);
      this.tweens.add({ targets: g, scaleX: 0.25, duration: 140 + r() * 60, yoyo: true, repeat: -1 });
      const wander = () => {
        this.tweens.add({
          targets: g,
          x: Phaser.Math.Clamp(g.x + (r() - 0.5) * 260, area.x, area.right),
          y: Phaser.Math.Clamp(g.y + (r() - 0.5) * 200, area.y, area.bottom),
          duration: 2200 + r() * 2000,
          ease: "Sine.easeInOut",
          onComplete: wander,
        });
      };
      wander();
    }
  }

  protected burst(x: number, y: number, n: number, radius = 50) {
    for (let i = 0; i < n; i++) {
      const sp = this.add.image(x, y, "sparkle").setScale(S).setDepth(9500);
      const a = (Math.PI * 2 * i) / n;
      this.tweens.add({ targets: sp, x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius, alpha: 0, angle: 180, duration: 650, onComplete: () => sp.destroy() });
    }
  }

  private dust(x: number, y: number) {
    const d = this.add.circle(x + (Math.random() - 0.5) * 10, y - 2, 5, 0xffffff, 0.55).setDepth(y - 1);
    this.tweens.add({ targets: d, scale: 1.8, alpha: 0, y: y - 10, duration: 420, onComplete: () => d.destroy() });
  }

  // ---------- bahaya: kawanan lebah ----------

  private buildHazards() {
    this.swarms = [];
    this.hearts = this.maxHearts;
    const hazards = this.ctx.store.def.hazards ?? [];
    for (const h of hazards) {
      const [x0, y0] = h.path[0];
      const bees = [0, 1, 2].map((i) => this.add.image(Math.cos(i * 2.1) * 18, Math.sin(i * 2.1) * 12, "bee").setScale(S * 0.9));
      const c = this.add.container(x0, y0, bees).setDepth(7500);
      c.setData("bees", bees);
      this.swarms.push(c);
      // patroli bolak-balik di sepanjang titik jalur
      const pts = [...h.path, ...h.path.slice(1, -1).reverse()];
      const legs = pts.map((p, i) => {
        const prev = pts[(i - 1 + pts.length) % pts.length];
        const d = Phaser.Math.Distance.Between(prev[0], prev[1], p[0], p[1]);
        return { x: p[0], y: p[1], duration: Math.max(300, (d / h.speed) * 1000), ease: "Sine.easeInOut" };
      });
      this.tweens.chain({ targets: c, tweens: [...legs.slice(1), legs[0]], loop: -1 });
    }
    if (hazards.length) this.ctx.bridge.toReact.emit("hearts", { hearts: this.hearts, max: this.maxHearts });
  }

  private updateHazards() {
    const t = this.time.now / 1000;
    for (const c of this.swarms) {
      (c.getData("bees") as Phaser.GameObjects.Image[]).forEach((b, i) => {
        const a = t * 4 + i * 2.1;
        b.setPosition(Math.cos(a) * 20, Math.sin(a * 1.3) * 13 - 18);
        b.setFlipX(Math.sin(a) > 0);
      });
      if (this.frozen || this.time.now < this.invulnUntil) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y - 20, c.x, c.y - 18);
      if (d < 34) this.hurt(c.x, c.y);
    }
  }

  private hurt(fromX: number, fromY: number) {
    this.hearts--;
    this.invulnUntil = this.time.now + 1400;
    sound.play("error");
    this.cameras.main.shake(180, 0.006);
    const a = Phaser.Math.Angle.Between(fromX, fromY, this.player.x, this.player.y);
    this.player.sprite.setPosition(this.player.x + Math.cos(a) * 70, this.player.y + Math.sin(a) * 70);
    this.tweens.add({ targets: this.player.sprite, alpha: 0.3, duration: 120, yoyo: true, repeat: 5, onComplete: () => this.player.sprite.setAlpha(1) });
    if (this.hearts <= 0) {
      // Muncul ulang di titik awal; tidak memengaruhi nilai, hanya waktu.
      this.frozen = true;
      this.cameras.main.fadeOut(400, 20, 40, 30);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.player.sprite.setPosition(this.start.x, this.start.y);
        this.hearts = this.maxHearts;
        this.ctx.bridge.toReact.emit("hearts", { hearts: this.hearts, max: this.maxHearts });
        this.cameras.main.fadeIn(500, 20, 40, 30);
        this.frozen = false;
      });
    }
    this.ctx.bridge.toReact.emit("hearts", { hearts: Math.max(0, this.hearts), max: this.maxHearts });
  }

  // ---------- NPC & objek ----------

  private buildInteractables() {
    const { def } = this.ctx.store;
    for (const n of def.npcs) {
      const key = `${n.look}-idle`;
      if (!this.anims.exists(key)) {
        this.anims.create({ key, frames: [{ key: `${n.look}-down-0` }, { key: `${n.look}-down-1` }], frameRate: 2, repeat: -1 });
      }
      const spr = this.add.sprite(n.x, n.y, `${n.look}-down-0`).setOrigin(0.5, 1).setScale(S).setDepth(n.y);
      spr.anims.play(key);
      this.block(n.x, n.y - 6, 26, 12);
      this.add
        .text(n.x, n.y + 4, n.name, { fontFamily: "Baloo 2, sans-serif", fontSize: "15px", color: "#ffffff", stroke: "#2b2b3a", strokeThickness: 4, fontStyle: "700" })
        .setOrigin(0.5, 0)
        .setDepth(n.y + 1);
      this.interactables.push({ id: n.id, label: `Bicara dengan ${n.name}`, x: n.x, y: n.y, obj: spr, marker: this.makeMarker(n.x, n.y - 74) });
    }
    for (const o of def.objects) {
      const img = this.prop(o.kind, o.x, o.y, o.collect ? undefined : { w: 40, h: 16 });
      if (o.collect) this.tweens.add({ targets: img, angle: { from: -6, to: 6 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.interactables.push({ id: o.id, label: o.label, x: o.x, y: o.y, obj: img, marker: this.makeMarker(o.x, o.y - img.displayHeight - 14) });
    }
  }

  private makeMarker(x: number, y: number) {
    const m = this.add.image(x, y, "marker").setOrigin(0.5, 1).setScale(S).setDepth(8000).setVisible(false);
    this.tweens.add({ targets: m, y: y - 8, duration: 520, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    return m;
  }

  private buildPrompt() {
    const bg = this.add.graphics();
    this.promptText = this.add.text(0, 0, "", { fontFamily: "Baloo 2, sans-serif", fontSize: "15px", color: "#2b2b3a", fontStyle: "700" }).setOrigin(0.5);
    this.prompt = this.add.container(0, 0, [bg, this.promptText]).setDepth(8500).setVisible(false);
    this.prompt.setData("bg", bg);
  }

  private showPrompt(target: Interactable | null) {
    // Di layar sentuh label sudah tampil di tombol aksi.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (!target || touch) {
      this.prompt.setVisible(false);
      return;
    }
    this.promptText.setText(`[E] ${target.label}`);
    const w = this.promptText.width + 22;
    const bg = this.prompt.getData("bg") as Phaser.GameObjects.Graphics;
    bg.clear();
    bg.fillStyle(0xffffff, 0.96);
    bg.lineStyle(3, 0x2b2b3a, 1);
    bg.fillRoundedRect(-w / 2, -15, w, 30, 12);
    bg.strokeRoundedRect(-w / 2, -15, w, 30, 12);
    const above = target.y - target.obj.displayHeight - (target.marker.visible ? 58 : 12);
    this.prompt.setPosition(target.x, above).setVisible(true);
  }

  // ---------- state quest -> visual ----------

  private applyState(s: QuestState, initial: boolean) {
    const targets = new Set(this.ctx.store.currentTargets());
    for (const it of this.interactables) it.marker.setVisible(targets.has(it.id));

    for (const id of s.collected) {
      const it = this.interactables.find((i) => i.id === id);
      if (!it || !it.obj.active) continue;
      this.interactables = this.interactables.filter((i) => i !== it);
      it.marker.destroy();
      if (initial) it.obj.destroy();
      else {
        this.burst(it.x, it.y - 20, 8);
        this.tweens.add({ targets: it.obj, y: it.obj.y - 40, alpha: 0, scale: 0, duration: 380, onComplete: () => it.obj.destroy() });
      }
    }

    const before = initial ? [] : this.lastState.effects;
    for (const e of s.effects) if (!before.includes(e)) this.onEffect(e, initial);

    if (!initial && s.xp > this.lastState.xp) this.player.celebrate();
    this.lastState = s;
  }

  // ---------- interaksi ----------

  private tryInteract() {
    if (this.frozen || !this.focusId) return;
    const it = this.interactables.find((i) => i.id === this.focusId);
    if (it && it.obj instanceof Phaser.GameObjects.Sprite) {
      this.tweens.add({ targets: it.obj, scaleY: S * 1.12, duration: 110, yoyo: true, onComplete: () => it.obj.setScale(S) });
    }
    this.ctx.bridge.toReact.emit("interact", { targetId: this.focusId });
  }

  update(_t: number, dt: number) {
    this.player.update(this.frozen);
    this.tick(dt);
    if (this.swarms.length) this.updateHazards();

    const body = this.player.sprite.body;
    if (body.speed > 20) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 170;
        this.dust(this.player.x, this.player.y);
        sound.play("step-foot");
      }
    }

    let best: Interactable | null = null;
    let bestD = INTERACT_RADIUS;
    for (const it of this.interactables) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, it.x, it.y);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    const id = this.frozen ? null : (best?.id ?? null);
    if (id !== this.focusId) {
      this.focusId = id;
      this.showPrompt(this.frozen ? null : best);
      if (id) sound.play("blip");
      this.ctx.bridge.toReact.emit("focus:changed", { targetId: id, label: best && !this.frozen ? best.label : null });
    }

    const targets = this.ctx.store.currentTargets();
    let goal: Interactable | undefined;
    let goalD = Infinity;
    for (const it of this.interactables) {
      if (!targets.includes(it.id)) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, it.x, it.y);
      if (d < goalD) {
        goalD = d;
        goal = it;
      }
    }
    const guideOn = this.ctx.store.def.guide !== false;
    if (guideOn && goal && goalD > 260 && !this.frozen) {
      const a = Phaser.Math.Angle.Between(this.player.x, this.player.y - 30, goal.x, goal.y - 30);
      this.guide
        .setVisible(true)
        .setPosition(this.player.x + Math.cos(a) * 70, this.player.y - 30 + Math.sin(a) * 70)
        .setRotation(a + Math.PI)
        .setAlpha(0.75 + 0.25 * Math.sin(this.time.now / 180));
    } else this.guide.setVisible(false);
  }
}

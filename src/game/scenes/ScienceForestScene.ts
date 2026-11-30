import Phaser from "phaser";
import { ART_SCALE } from "../context";
import { WorldScene, S, rng } from "./WorldScene";
import { sound } from "../../audio/sound";

const POND = { x: 1130, y: 700, rx: 120, ry: 62 };
const PATH: Array<[number, number] | null> = [
  [120, 720], [380, 690], [520, 700], [760, 620], [1060, 520], null,
  [760, 620], [880, 800], [1220, 900], [1600, 1010], null,
  [1060, 520], [1290, 470], [1290, 690],
];

function distToSegment(px: number, py: number, a: [number, number], b: [number, number]) {
  const [x1, y1] = a;
  const [x2, y2] = b;
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  const t = Phaser.Math.Clamp(((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

/** WORLD 02 — Science Forest, misi Hutan yang Layu. */
export class ScienceForestScene extends WorldScene {
  protected readonly worldW = 2000;
  protected readonly worldH = 1400;
  protected readonly start = { x: 200, y: 720 };
  protected readonly ambience = "forest" as const;
  protected readonly groundColor = "#cdbf7a";

  private greenGround!: Phaser.GameObjects.TileSprite;
  private trees: Array<{ dry: Phaser.GameObjects.Image; green: Phaser.GameObjects.Image }> = [];
  private gardens: Phaser.GameObjects.Image[] = [];
  private pondWater!: Phaser.GameObjects.Ellipse;
  private pondShine!: Phaser.GameObjects.Graphics;

  constructor() {
    super("ScienceForest");
  }

  protected buildWorld() {
    this.trees = [];
    this.gardens = [];
    this.groundTiles("grass-dry", "grass-dry", 11, 0);
    this.greenGround = this.add
      .tileSprite(0, 0, this.worldW * ART_SCALE, this.worldH * ART_SCALE, "grass-0")
      .setOrigin(0)
      .setScale(S)
      .setDepth(-9.5)
      .setAlpha(0);
    this.path(PATH, 50, 0xd9bf86);

    // pondok penelitian, panel, kolam
    this.prop("research-hut", 1060, 420, { w: 170, h: 60 });
    this.buildPond();

    // kebun Bu Tani
    for (const y of [1000, 1170]) this.gardens.push(this.prop("garden-dry", 1790, y, { w: 150, h: 96, dy: 8 }));
    this.prop("signpost", 380, 650, { w: 14, h: 10 });

    this.buildTrees();
    this.butterflies(5, new Phaser.Geom.Rectangle(300, 300, 1400, 900), 5);
  }

  private buildPond() {
    const g = this.add.graphics().setDepth(-7);
    g.fillStyle(0xb39a6a, 1);
    g.fillEllipse(POND.x, POND.y, POND.rx * 2 + 26, POND.ry * 2 + 22);
    g.fillStyle(0x8a6f46, 1);
    g.fillEllipse(POND.x, POND.y, POND.rx * 2, POND.ry * 2);
    // retakan lumpur kering
    g.lineStyle(3, 0x6f5634, 1);
    for (const [x1, y1, x2, y2] of [[-60, -10, -20, 10], [-20, 10, 10, -20], [10, -20, 50, 0], [10, -20, 0, 30], [-40, 20, -70, 30]]) {
      g.lineBetween(POND.x + x1, POND.y + y1, POND.x + x2, POND.y + y2);
    }
    this.pondWater = this.add.ellipse(POND.x, POND.y, POND.rx * 2, POND.ry * 2, 0x4fb3e8).setDepth(-6).setScale(0.1).setAlpha(0);
    this.pondShine = this.add.graphics().setDepth(-5).setAlpha(0);
    this.pondShine.lineStyle(4, 0xbde8ff, 1);
    this.pondShine.beginPath();
    this.pondShine.arc(POND.x - 30, POND.y - 10, 40, Math.PI * 1.1, Math.PI * 1.5);
    this.pondShine.strokePath();
    this.pondShine.beginPath();
    this.pondShine.arc(POND.x + 40, POND.y + 15, 28, Math.PI * 0.1, Math.PI * 0.5);
    this.pondShine.strokePath();
    this.block(POND.x, POND.y, POND.rx * 1.8, POND.ry * 1.6);
  }

  private buildTrees() {
    const r = rng(77);
    const clear = this.clearPoints();
    const segs: Array<[[number, number], [number, number]]> = [];
    for (let i = 1; i < PATH.length; i++) {
      const a = PATH[i - 1];
      const b = PATH[i];
      if (a && b) segs.push([a, b]);
    }
    const ok = (x: number, y: number) =>
      clear.every(([cx, cy]) => Math.hypot(cx - x, cy - y) > 120) &&
      segs.every(([a, b]) => distToSegment(x, y, a, b) > 60) &&
      Math.hypot((x - POND.x) / (POND.rx + 70), (y - POND.y) / (POND.ry + 70)) > 1 &&
      !(x > 940 && x < 1200 && y > 230 && y < 470) &&
      !(x > 1680 && x < 1900 && y > 880 && y < 1210) &&
      !(x > 760 && x < 1000 && y > 780 && y < 900);

    const place = (x: number, y: number) => {
      if (!ok(x, y)) return;
      const v = r() > 0.5 ? 1 : 0;
      const dry = this.prop(`ftree-dry-${v}`, x, y, { w: 26, h: 14 });
      const green = this.add.image(x, y, `ftree-${v}`).setOrigin(0.5, 1).setScale(S).setDepth(y + 0.1).setAlpha(0);
      this.trees.push({ dry, green });
    };
    for (let i = 0; i < 150; i++) place(60 + r() * (this.worldW - 120), 80 + r() * (this.worldH - 100));
    for (let x = 40; x < this.worldW; x += 110) {
      place(x + r() * 30, 80);
      place(x + r() * 30, this.worldH - 10);
    }
    for (let y = 180; y < this.worldH; y += 120) {
      place(30, y + r() * 30);
      place(this.worldW - 30, y + r() * 30);
    }
    for (let i = 0; i < 30; i++) {
      const x = 80 + r() * (this.worldW - 160);
      const y = 100 + r() * (this.worldH - 200);
      if (ok(x, y)) this.prop(r() > 0.4 ? "mushroom" : "log", x, y);
    }
  }

  private objectImage(id: string) {
    return this.interactables.find((i) => i.id === id)?.obj as Phaser.GameObjects.Image | undefined;
  }

  protected onEffect(effect: string, initial: boolean) {
    if (effect === "pump:on") {
      this.objectImage("solar")?.setTexture("solar-clean");
      if (initial) {
        this.pondWater.setScale(1).setAlpha(1);
        this.pondShine.setAlpha(0.9);
        return;
      }
      sound.play("magic");
      this.burst(1290, 380, 10, 60);
      this.tweens.add({ targets: this.pondWater, scale: 1, alpha: 1, duration: 2400, ease: "Sine.easeOut" });
      this.tweens.add({ targets: this.pondShine, alpha: 0.9, delay: 1800, duration: 800 });
      const pump = this.objectImage("pump");
      if (pump) this.tweens.add({ targets: pump, angle: { from: -3, to: 3 }, duration: 90, yoyo: true, repeat: 12, onComplete: () => pump.setAngle(0) });
      return;
    }
    if (effect === "forest:bloom") {
      this.objectImage("plot")?.setTexture("plot-planted");
      for (const g of this.gardens) g.setTexture("garden-green");
      if (initial) {
        this.greenGround.setAlpha(1);
        for (const t of this.trees) {
          t.green.setAlpha(1);
          t.dry.setAlpha(0);
        }
        return;
      }
      sound.play("magic");
      this.cameras.main.flash(600, 255, 255, 255);
      this.burst(880, 840, 12, 90);
      this.tweens.add({ targets: this.greenGround, alpha: 1, duration: 3000, ease: "Sine.easeInOut" });
      // pohon menghijau bergelombang dari lahan yang ditanami
      for (const t of this.trees) {
        const d = Phaser.Math.Distance.Between(880, 880, t.dry.x, t.dry.y);
        this.tweens.add({ targets: t.green, alpha: 1, delay: d * 1.6, duration: 700 });
        this.tweens.add({ targets: t.dry, alpha: 0, delay: d * 1.6 + 300, duration: 500 });
      }
    }
  }
}

import Phaser from "phaser";
import { ART_SCALE } from "../context";
import { WorldScene, S, rng } from "./WorldScene";
import { sound } from "../../audio/sound";

const RIVER_HALF = 95;
const BRIDGE_Y = 700;

/** Pusat sungai berkelok, sebagai fungsi y. */
const riverX = (y: number) => 1000 + 60 * Math.sin(y / 250);

/** WORLD 01 — Islamic Village, misi The Lost River. */
export class LostRiverScene extends WorldScene {
  protected readonly worldW = 2000;
  protected readonly worldH = 1400;
  protected readonly start = { x: 400, y: 580 };
  protected readonly ambience = "river" as const;
  protected readonly groundColor = "#86c96f";

  private waterDirty!: Phaser.GameObjects.TileSprite;
  private waterClean!: Phaser.GameObjects.TileSprite;
  private garden!: Phaser.GameObjects.Image;

  constructor() {
    super("LostRiver");
  }

  protected buildWorld() {
    this.groundTiles("grass-0", "grass-1", 7, 90);
    this.path([[260, 470], [520, 480], [640, 620], [riverX(BRIDGE_Y) - 140, BRIDGE_Y], null, [riverX(BRIDGE_Y) + 140, BRIDGE_Y], [1420, 690], [1540, 800], null, [640, 620], [420, 900], [360, 1050]]);
    this.buildRiver();
    this.buildVillage();
    this.buildForest();
    this.butterflies(6, new Phaser.Geom.Rectangle(100, 200, 800, 1000), 3);
    this.butterflies(4, new Phaser.Geom.Rectangle(1200, 150, 700, 1100), 9);
  }

  protected tick(dt: number) {
    this.waterDirty.tilePositionY -= dt * 0.03;
    this.waterClean.tilePositionY -= dt * 0.05;
  }

  protected onEffect(effect: string, initial: boolean) {
    if (effect !== "river:clean") return;
    this.garden.setTexture("garden-green");
    if (initial) {
      this.waterClean.setAlpha(1);
      return;
    }
    sound.play("magic");
    this.tweens.add({ targets: this.waterClean, alpha: 1, duration: 2200, ease: "Sine.easeInOut" });
    this.cameras.main.flash(500, 255, 255, 255);
    for (let y = 80; y < this.worldH; y += 120) this.burst(riverX(y), y, 4);
    this.burst(640, 1080, 10, 80);
  }

  private riverPolygon(extra: number): Phaser.Geom.Point[] {
    const left: Phaser.Geom.Point[] = [];
    const right: Phaser.Geom.Point[] = [];
    for (let y = -40; y <= this.worldH + 40; y += 20) {
      left.push(new Phaser.Geom.Point(riverX(y) - RIVER_HALF - extra, y));
      right.unshift(new Phaser.Geom.Point(riverX(y) + RIVER_HALF + extra, y));
    }
    return [...left, ...right];
  }

  private buildRiver() {
    const bank = this.add.graphics().setDepth(-7);
    bank.fillStyle(0xe8d49a, 1);
    bank.fillPoints(this.riverPolygon(16), true);
    bank.fillStyle(0xd4bb7c, 1);
    bank.fillPoints(this.riverPolygon(6), true);

    const maskG = this.make.graphics({}, false);
    maskG.fillStyle(0xffffff);
    maskG.fillPoints(this.riverPolygon(0), true);
    const mask = maskG.createGeometryMask();

    const W2 = this.worldW * ART_SCALE;
    const H2 = this.worldH * ART_SCALE;
    this.waterDirty = this.add.tileSprite(0, 0, W2, H2, "water-dirty").setOrigin(0).setScale(S).setDepth(-6).setMask(mask);
    this.waterClean = this.add.tileSprite(0, 0, W2, H2, "water-clean").setOrigin(0).setScale(S).setDepth(-5).setMask(mask).setAlpha(0);

    for (let y = 0; y < this.worldH; y += 40) {
      if (y + 40 > BRIDGE_Y - 48 && y < BRIDGE_Y + 48) continue;
      this.block(riverX(y + 20), y + 20, RIVER_HALF * 2 - 10, 40);
    }

    const bx = riverX(BRIDGE_Y);
    this.add.image(bx, BRIDGE_Y, "bridge").setScale(S).setDepth(-4);
    this.block(bx, BRIDGE_Y - 54, 290, 10);
    this.block(bx, BRIDGE_Y + 56, 290, 10);

    const r = rng(21);
    for (let i = 0; i < 18; i++) {
      const y = 60 + r() * (this.worldH - 120);
      if (Math.abs(y - BRIDGE_Y) < 110) continue;
      const side = r() > 0.5 ? 1 : -1;
      this.prop("rock", riverX(y) + side * (RIVER_HALF + 26), y);
    }
  }

  private buildVillage() {
    this.prop("masjid", 520, 360, { w: 210, h: 80 });
    this.prop("house-red", 210, 400, { w: 140, h: 60 });
    this.prop("house-blue", 210, 760, { w: 140, h: 60 });
    this.prop("house-orange", 720, 800, { w: 140, h: 60 });
    this.prop("wudhu", 360, 950, { w: 120, h: 40 });
    this.garden = this.prop("garden-dry", 640, 1140, { w: 150, h: 96, dy: 8 });
    for (let x = 60; x < 820; x += 64) this.prop("fence", x, 1290, { w: 64, h: 14 });
    for (const [x, y] of [[360, 560], [100, 600], [860, 420], [120, 1060], [520, 1250]] as const) this.prop("bush", x, y, { w: 44, h: 18 });
  }

  private buildForest() {
    const r = rng(42);
    const keepClear = this.clearPoints();
    const ok = (x: number, y: number) =>
      keepClear.every(([cx, cy]) => Math.hypot(cx - x, cy - y) > 130) &&
      Math.abs(x - riverX(y)) > RIVER_HALF + 70 &&
      !(Math.abs(y - BRIDGE_Y) < 120 && x > 1100 && x < 1560) &&
      !(Math.abs(y - 760) < 70 && x > 1380 && x < 1620);

    const place = (x: number, y: number) => {
      if (!ok(x, y)) return;
      this.prop(r() > 0.6 ? "tree-1" : "tree-0", x, y, { w: 30, h: 16 });
    };

    for (let i = 0; i < 70; i++) place(1180 + r() * 780, 60 + r() * (this.worldH - 80));
    for (let x = 40; x < this.worldW; x += 120) {
      place(x + r() * 30, 70);
      place(x + r() * 30, this.worldH - 20);
    }
    for (let y = 160; y < this.worldH; y += 130) {
      place(40, y + r() * 30);
      place(this.worldW - 40, y + r() * 30);
    }
    for (let i = 0; i < 14; i++) {
      const x = 1180 + r() * 760;
      const y = 80 + r() * (this.worldH - 160);
      if (ok(x, y)) this.prop("bush", x, y, { w: 44, h: 18 });
    }
  }
}

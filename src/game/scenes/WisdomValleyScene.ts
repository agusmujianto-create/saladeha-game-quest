import Phaser from "phaser";
import { ART_SCALE } from "../context";
import { WorldScene, S } from "./WorldScene";
import { sound } from "../../audio/sound";

/**
 * WORLD 03 — Lembah Hikmah (level HOTS).
 * Labirin tebing berpetak 64px. Tiga ruang dipisah gerbang; gerbang terbuka
 * bila semua lempeng teka-tekinya tertutup batu (dorong batu ala Sokoban).
 */

const TILE = 64;
const COLS = 26;
const ROWS = 18;

type Cell = [number, number];

interface PuzzleDef {
  id: string;
  plates: Cell[];
  boulders: Cell[];
  gate: Cell;
}

const PUZZLES: PuzzleDef[] = [
  { id: "a", plates: [[7, 12]], boulders: [[5, 10]], gate: [9, 9] },
  { id: "b", plates: [[13, 4], [15, 4]], boulders: [[13, 7], [15, 7]], gate: [18, 9] },
];

const INNER_WALLS: Cell[] = [
  // ruang 1
  [2, 6], [3, 6], [6, 3], [6, 4], [6, 5], [7, 6],
  // ruang 2
  [11, 12], [12, 12], [13, 12], [16, 11], [16, 12], [16, 13], [14, 5], [14, 6],
  // ruang 3
  [23, 3], [24, 3], [20, 13], [21, 13], [22, 13],
];

const key = (c: number, r: number) => `${c},${r}`;
const center = (c: number, r: number) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 });

interface Boulder {
  img: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  puzzle: PuzzleDef;
  home: Cell;
  cell: Cell;
  moving: boolean;
  /** Lama (ms) pemain terus mendorong batu ini; direset bila sentuhan terputus. */
  touchMs: number;
  touched: boolean;
}

export class WisdomValleyScene extends WorldScene {
  protected readonly worldW = COLS * TILE;
  protected readonly worldH = ROWS * TILE;
  protected readonly start = { x: 2 * TILE + 32, y: 9 * TILE + 56 };
  protected readonly ambience = "forest" as const;
  protected readonly groundColor = "#d8c9a8";

  private walls = new Set<string>();
  private boulders: Boulder[] = [];
  private boulderGroup!: Phaser.Physics.Arcade.StaticGroup;
  private plates = new Map<string, Phaser.GameObjects.Image>();
  private gates = new Map<string, { img: Phaser.GameObjects.Image; zone: Phaser.GameObjects.Zone; open: boolean }>();
  private solved = new Set<string>();

  constructor() {
    super("WisdomValley");
  }

  protected buildWorld() {
    this.walls.clear();
    this.boulders = [];
    this.plates.clear();
    this.gates.clear();
    this.solved.clear();

    this.add.tileSprite(0, 0, this.worldW * ART_SCALE, this.worldH * ART_SCALE, "stone-floor").setOrigin(0).setScale(S).setDepth(-10);

    const gateCells = new Set(PUZZLES.map((p) => key(...p.gate)));
    const wallCells: Cell[] = [];
    for (let c = 0; c < COLS; c++)
      for (let r = 0; r < ROWS; r++) {
        const border = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
        const divider = (c === 9 || c === 18) && !gateCells.has(key(c, r));
        if (border || divider) wallCells.push([c, r]);
      }
    wallCells.push(...INNER_WALLS);
    for (const [c, r] of wallCells) {
      this.walls.add(key(c, r));
      const { x, y } = center(c, r);
      this.add.image(x, y + TILE / 2, "cliff").setOrigin(0.5, 1).setScale(S).setDepth(y + TILE / 2);
      this.block(x, y, TILE, TILE);
    }

    for (const p of PUZZLES) {
      for (const [c, r] of p.plates) {
        const { x, y } = center(c, r);
        this.plates.set(key(c, r), this.add.image(x, y, "plate-up").setScale(S).setDepth(-5));
      }
      const [gc, gr] = p.gate;
      const g = center(gc, gr);
      const img = this.add.image(g.x, g.y + TILE / 2, "gate-closed").setOrigin(0.5, 1).setScale(S).setDepth(g.y + TILE / 2);
      const zone = this.add.zone(g.x, g.y, TILE, TILE);
      this.physics.add.existing(zone, true);
      this.obstacles.add(zone);
      this.gates.set(p.id, { img, zone, open: false });
    }

    this.boulderGroup = this.physics.add.staticGroup();
    for (const p of PUZZLES)
      for (const cell of p.boulders) {
        const { x, y } = center(...cell);
        const img = this.boulderGroup.create(x, y, "boulder") as Phaser.Types.Physics.Arcade.ImageWithStaticBody;
        img.setScale(S).setDepth(y + TILE / 2 - 4);
        img.body.setSize(TILE - 8, TILE - 8);
        img.refreshBody();
        this.boulders.push({ img, puzzle: p, home: [...cell], cell: [...cell], moving: false, touchMs: 0, touched: false });
      }

    // obor kristal kecil sebagai hiasan di dinding
    for (const [c, r] of [[4, 1], [12, 1], [21, 1], [6, 16], [14, 16], [22, 16]] as Cell[]) {
      const { x, y } = center(c, r);
      const glow = this.add.circle(x, y + 10, 10, 0x9fe6ff, 0.7).setDepth(y + TILE);
      this.tweens.add({ targets: glow, alpha: 0.25, duration: 900 + c * 30, yoyo: true, repeat: -1 });
    }
  }

  protected afterPlayer() {
    this.physics.add.collider(this.player.sprite, this.boulderGroup, (_p, b) => this.tryPush(b as Phaser.Types.Physics.Arcade.ImageWithStaticBody));
    const kb = this.input.keyboard!;
    const reset = () => this.resetPuzzles();
    kb.on("keydown-R", reset);
    this.cleanup.push(() => kb.off("keydown-R", reset));
    this.cleanup.push(this.ctx.bridge.toGame.on("puzzle:reset", reset));
  }

  // ---------- dorong batu ----------

  private occupied(c: number, r: number, except: Boulder) {
    if (c <= 0 || r <= 0 || c >= COLS - 1 || r >= ROWS - 1) return true;
    if (this.walls.has(key(c, r))) return true;
    for (const p of PUZZLES) if (key(...p.gate) === key(c, r) && !this.gates.get(p.id)!.open) return true;
    if (this.boulders.some((b) => b !== except && b.cell[0] === c && b.cell[1] === r)) return true;
    const def = this.ctx.store.def;
    const tileOf = (x: number, y: number) => [Math.floor(x / TILE), Math.floor((y - 8) / TILE)];
    for (const o of [...def.npcs, ...def.objects]) {
      const [oc, or] = tileOf(o.x, o.y);
      if (oc === c && or === r) return true;
    }
    return false;
  }

  private tryPush(img: Phaser.Types.Physics.Arcade.ImageWithStaticBody) {
    const b = this.boulders.find((x) => x.img === img);
    if (!b || b.moving || this.frozen || this.solved.has(b.puzzle.id)) return;
    const { x: ix, y: iy } = this.player.intent;
    if (Math.abs(ix) < 0.3 && Math.abs(iy) < 0.3) return;
    const horiz = Math.abs(ix) > Math.abs(iy);
    const dc = horiz ? Math.sign(ix) : 0;
    const dr = horiz ? 0 : Math.sign(iy);
    // pemain harus berada di sisi berlawanan dari arah dorong
    const px = this.player.x;
    const py = this.player.y - 8;
    const aligned = horiz ? Math.abs(py - b.img.y) < 30 && Math.sign(b.img.x - px) === dc : Math.abs(px - b.img.x) < 30 && Math.sign(b.img.y - py) === dr;
    if (!aligned) return;

    // Hitung lama dorongan dari delta frame (tahan terhadap frame tersendat).
    b.touched = true;
    const before = b.touchMs;
    b.touchMs += Math.min(this.game.loop.delta, 50);
    if (b.touchMs < 140) return;

    const [c, r] = [b.cell[0] + dc, b.cell[1] + dr];
    if (this.occupied(c, r, b)) {
      if (before < 600 && b.touchMs >= 600) sound.play("blip");
      return;
    }
    b.touchMs = 0;
    this.moveBoulder(b, [c, r], true);
  }

  private moveBoulder(b: Boulder, to: Cell, animate: boolean) {
    b.cell = [...to];
    const { x, y } = center(...to);
    const done = () => {
      b.moving = false;
      b.img.setDepth(y + TILE / 2 - 4);
      b.img.refreshBody();
      this.checkPuzzles();
    };
    if (!animate) {
      b.img.setPosition(x, y);
      done();
      return;
    }
    b.moving = true;
    sound.play("step-foot");
    this.tweens.add({ targets: b.img, x, y, duration: 170, ease: "Quad.easeOut", onComplete: done });
  }

  private checkPuzzles() {
    for (const [k, img] of this.plates) {
      const pressed = this.boulders.some((b) => key(...b.cell) === k);
      img.setTexture(pressed ? "plate-down" : "plate-up");
    }
    for (const p of PUZZLES) {
      if (this.solved.has(p.id)) continue;
      const all = p.plates.every(([c, r]) => this.boulders.some((b) => b.puzzle === p && b.cell[0] === c && b.cell[1] === r));
      if (all) {
        this.solved.add(p.id);
        this.ctx.bridge.toReact.emit("puzzle:solved", { id: p.id });
      }
    }
  }

  /** Collider dijalankan setelah update; sentuhan yang tidak berlanjut mengulang hitungan. */
  protected tick() {
    for (const b of this.boulders) {
      if (!b.touched) b.touchMs = 0;
      b.touched = false;
    }
  }

  private resetPuzzles() {
    let moved = false;
    for (const b of this.boulders) {
      if (this.solved.has(b.puzzle.id) || b.moving) continue;
      if (b.cell[0] !== b.home[0] || b.cell[1] !== b.home[1]) {
        moved = true;
        this.moveBoulder(b, b.home, false);
        this.burst(b.img.x, b.img.y, 6, 30);
      }
    }
    if (moved) sound.play("magic");
  }

  // ---------- efek ----------

  protected onEffect(effect: string, initial: boolean) {
    if (effect.startsWith("puzzle:")) {
      const id = effect.slice(7);
      const p = PUZZLES.find((x) => x.id === id);
      const g = this.gates.get(id);
      if (!p || !g || g.open) return;
      this.solved.add(id);
      if (initial) {
        // pulihkan: batu sudah di atas lempeng
        p.plates.forEach((plate, i) => {
          const b = this.boulders.filter((x) => x.puzzle === p)[i];
          if (b) this.moveBoulder(b, plate, false);
        });
      }
      g.open = true;
      g.img.setTexture("gate-open").setDepth(g.img.y - TILE);
      (g.zone.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      if (!initial) {
        sound.play("magic");
        this.cameras.main.flash(300, 255, 250, 220);
        this.burst(g.img.x, g.img.y - 40, 10, 60);
      }
      return;
    }
    if (effect === "crystal:glow") {
      const crystal = this.interactables.find((i) => i.id === "crystal")?.obj as Phaser.GameObjects.Image | undefined;
      crystal?.setTexture("crystal-glow");
      if (!initial && crystal) {
        sound.play("magic");
        this.cameras.main.flash(600, 220, 245, 255);
        this.burst(crystal.x, crystal.y - 50, 14, 90);
      }
    }
  }
}

import Phaser from "phaser";
import { ART_SCALE } from "../context";
import type { VirtualStick } from "../bridge";

type Dir = "down" | "up" | "side";

const SPEED = 210;

export class Player {
  readonly sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private dir: Dir = "down";
  /** Arah yang sedang ditekan pemain (sebelum tabrakan), untuk mendorong batu. */
  intent = { x: 0, y: 0 };
  private keys: Record<"up" | "down" | "left" | "right" | "w" | "a" | "s" | "d", Phaser.Input.Keyboard.Key>;

  constructor(
    private scene: Phaser.Scene,
    x: number,
    y: number,
    private look: "boy" | "girl",
    private stick: VirtualStick,
  ) {
    for (const d of ["down", "up", "side"] as Dir[]) {
      const key = `${look}-walk-${d}`;
      if (!scene.anims.exists(key)) {
        scene.anims.create({ key, frames: [0, 1, 2, 3].map((f) => ({ key: `${look}-${d}-${f}` })), frameRate: 9, repeat: -1 });
      }
    }
    this.sprite = scene.physics.add.sprite(x, y, `${look}-down-0`).setOrigin(0.5, 1).setScale(1 / ART_SCALE);
    // Badan tabrakan kecil di kaki (koordinat tekstur 2x).
    this.sprite.body.setSize(22 * ART_SCALE, 10 * ART_SCALE).setOffset(13 * ART_SCALE, 50 * ART_SCALE);
    this.sprite.setCollideWorldBounds(true);

    const kb = scene.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: kb.addKey(K.UP), down: kb.addKey(K.DOWN), left: kb.addKey(K.LEFT), right: kb.addKey(K.RIGHT),
      w: kb.addKey(K.W), a: kb.addKey(K.A), s: kb.addKey(K.S), d: kb.addKey(K.D),
    };
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }

  update(frozen: boolean) {
    let vx = 0;
    let vy = 0;
    if (!frozen) {
      const k = this.keys;
      vx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
      vy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
      if (vx === 0 && vy === 0 && (Math.abs(this.stick.x) > 0.15 || Math.abs(this.stick.y) > 0.15)) {
        vx = this.stick.x;
        vy = this.stick.y;
      }
    }

    this.intent = { x: vx, y: vy };
    const len = Math.hypot(vx, vy);
    if (len > 1) {
      vx /= len;
      vy /= len;
    }
    this.sprite.setVelocity(vx * SPEED, vy * SPEED);

    const moving = len > 0.05;
    if (moving) {
      if (Math.abs(vx) > Math.abs(vy)) {
        this.dir = "side";
        this.sprite.setFlipX(vx < 0);
      } else {
        this.dir = vy < 0 ? "up" : "down";
        this.sprite.setFlipX(false);
      }
      this.sprite.anims.play(`${this.look}-walk-${this.dir}`, true);
    } else {
      this.sprite.anims.stop();
      this.sprite.setTexture(`${this.look}-${this.dir}-0`);
    }
    this.sprite.setDepth(this.sprite.y);
  }

  celebrate() {
    const base = 1 / ART_SCALE;
    this.scene.tweens.add({ targets: this.sprite, scaleY: base * 1.18, scaleX: base * 0.9, duration: 140, yoyo: true, repeat: 2, ease: "Sine.easeOut", onComplete: () => this.sprite.setScale(base) });
  }
}

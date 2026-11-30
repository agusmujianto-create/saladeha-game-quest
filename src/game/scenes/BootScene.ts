import Phaser from "phaser";
import { ASSET_KEYS, artUrl } from "../art/manifest";
import { ART_SCALE, getContext } from "../context";

/** Hasil rasterisasi disimpan per halaman: masuk dunia kedua tidak perlu menggambar ulang. */
const cache = new Map<string, Promise<HTMLCanvasElement>>();

function rasterize(key: string): Promise<HTMLCanvasElement> {
  let p = cache.get(key);
  if (!p) {
    p = new Promise<HTMLCanvasElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth * ART_SCALE;
        const h = img.naturalHeight * ART_SCALE;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        resolve(canvas);
      };
      img.onerror = () => {
        cache.delete(key);
        reject(new Error(`Gagal memuat aset ${key}`));
      };
      img.src = artUrl(key);
    });
    cache.set(key, p);
  }
  return p;
}

/** Memuat semua tekstur dari manifest (SVG dirasterisasi 2x), lalu masuk ke dunia. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  create() {
    const { width, height } = this.scale;
    const bar = this.add.rectangle(width / 2 - 140, height / 2, 0, 14, 0xf7c843).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, 284, 20).setStrokeStyle(3, 0xffffff);
    this.add.text(width / 2, height / 2 - 34, "Memuat dunia Salamdeha...", { fontFamily: "Baloo 2, sans-serif", fontSize: "20px", color: "#ffffff" }).setOrigin(0.5);

    let done = 0;
    // Game bisa dihancurkan (keluar ke peta) sebelum semua aset selesai.
    const alive = () => !!this.sys.game && !!this.sys.game.renderer && this.sys.isActive();

    Promise.all(
      ASSET_KEYS.map(async (key) => {
        const canvas = await rasterize(key);
        if (!alive()) return;
        if (!this.textures.exists(key)) this.textures.addCanvas(key, canvas);
        done++;
        bar.width = (280 * done) / ASSET_KEYS.length;
      }),
    )
      .then(() => {
        if (alive()) this.scene.start(getContext(this).scene);
      })
      .catch((e: Error) => {
        this.add.text(width / 2, height / 2 + 40, e.message, { color: "#ffb4b4", fontSize: "16px" }).setOrigin(0.5);
      });
  }
}

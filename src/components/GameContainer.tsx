import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { BootScene } from "../game/scenes/BootScene";
import { LostRiverScene } from "../game/scenes/LostRiverScene";
import { ScienceForestScene } from "../game/scenes/ScienceForestScene";
import { WisdomValleyScene } from "../game/scenes/WisdomValleyScene";
import { setContext, type GameContext } from "../game/context";

/**
 * Pemilik siklus hidup Phaser.Game. Dibuat sekali per mount,
 * dihancurkan saat unmount (aman untuk StrictMode).
 */
export function GameContainer({ ctx }: { ctx: GameContext }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current,
      backgroundColor: "#2f7d4f",
      scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
      physics: { default: "arcade", arcade: { debug: false } },
      render: { antialias: true, roundPixels: false },
      input: { activePointers: 3 },
      callbacks: { preBoot: (g) => setContext(g, ctx) },
      scene: [BootScene, LostRiverScene, ScienceForestScene, WisdomValleyScene],
    });
    // Kait debug hanya di mode dev (untuk uji otomatis), tidak ada di build produksi.
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__sqGame = game;
    return () => game.destroy(true);
  }, [ctx]);

  return <div ref={host} className="game-host" />;
}

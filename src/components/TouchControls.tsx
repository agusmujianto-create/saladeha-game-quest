import { useRef, useState } from "react";
import type { VirtualStick } from "../game/bridge";

const RADIUS = 52;

/** Joystick virtual + tombol aksi untuk layar sentuh. */
export function TouchControls({ stick, actionLabel, onAction }: { stick: VirtualStick; actionLabel: string | null; onAction: () => void }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pid = useRef<number | null>(null);

  const move = (e: React.PointerEvent) => {
    if (pid.current !== e.pointerId || !base.current) return;
    const r = base.current.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    stick.x = dx / RADIUS;
    stick.y = dy / RADIUS;
  };

  const end = (e: React.PointerEvent) => {
    if (pid.current !== e.pointerId) return;
    pid.current = null;
    setKnob({ x: 0, y: 0 });
    stick.x = 0;
    stick.y = 0;
  };

  return (
    <>
      <div
        ref={base}
        className="stick"
        onPointerDown={(e) => {
          pid.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div className="stick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <button className={`action-btn ${actionLabel ? "ready" : ""}`} onPointerDown={(e) => { e.preventDefault(); onAction(); }} aria-label={actionLabel ?? "Aksi"}>
        <span className="action-icon">✋</span>
        {actionLabel && <span className="action-label">{actionLabel}</span>}
      </button>
    </>
  );
}

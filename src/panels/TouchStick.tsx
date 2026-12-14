import { useRef, useState } from "react";
import { useApp } from "../state/store";
import { walk } from "../scene/WalkControls";
import { PHONE } from "../scene/kit";

const R = 48; // stick travel in px

const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

/** The on-screen stick for the walking views on touch screens (X3, X6): up walks, left and right turn or strafe. */
export function TouchStick() {
  const view = useApp((s) => s.view);
  const [knob, setKnob] = useState<[number, number]>([0, 0]);
  const origin = useRef<{ id: number; x: number; y: number } | null>(null);
  if (view === "orbit" || !(PHONE || coarse)) return null;

  const set = (x: number, y: number) => {
    const len = Math.hypot(x, y), k = len > R ? R / len : 1;
    setKnob([x * k, y * k]);
    walk.stick = [(x * k) / R, (-y * k) / R];
  };
  const end = () => {
    origin.current = null;
    setKnob([0, 0]);
    walk.stick = [0, 0];
  };
  return (
    <div
      data-testid="touch-stick"
      className="fixed bottom-6 left-6 z-20 h-32 w-32 touch-none rounded-full border-2 border-ink bg-paper/70"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 };
        set(e.clientX - origin.current.x, e.clientY - origin.current.y);
      }}
      onPointerMove={(e) => {
        if (origin.current?.id === e.pointerId) set(e.clientX - origin.current.x, e.clientY - origin.current.y);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className="absolute top-1/2 left-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal"
        style={{ transform: `translate(calc(-50% + ${knob[0]}px), calc(-50% + ${knob[1]}px))` }}
      />
    </div>
  );
}

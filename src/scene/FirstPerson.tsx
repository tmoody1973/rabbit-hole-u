import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { setView, useApp } from "../state/store";
import { walk } from "./WalkControls";

const SENS = 0.0025; // radians per pixel
const PITCH_MAX = 1.25;

/**
 * Look input for first person (X6): pointer lock on desktop, drag-to-look on touch and whenever the lock is
 * refused. Looking writes `walk.heading` and `walk.pitch`; WalkControls moves and places the camera.
 * Leaving the lock with Escape returns to orbit, because the browser swallows that key while locked.
 */
export function FirstPerson() {
  const view = useApp((s) => s.view);
  const el = useThree((s) => s.gl.domElement);

  useEffect(() => {
    if (view !== "first") return;
    walk.pitch = 0;
    const lock = () => {
      try {
        void Promise.resolve(el.requestPointerLock?.()).catch(() => {});
      } catch { /* refused: drag-to-look still works */ }
    };
    const look = (dx: number, dy: number) => {
      walk.heading -= dx * SENS;
      walk.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, walk.pitch - dy * SENS));
    };
    let drag: { id: number; x: number; y: number } | null = null;
    let hadLock = false;

    const down = (e: PointerEvent) => {
      if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (e.pointerType === "mouse" && document.pointerLockElement !== el) lock();
    };
    const move = (e: PointerEvent) => {
      if (document.pointerLockElement === el) return look(e.movementX, e.movementY);
      if (!drag || drag.id !== e.pointerId) return;
      look(e.clientX - drag.x, e.clientY - drag.y);
      drag = { ...drag, x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (drag?.id === e.pointerId) drag = null;
    };
    const lockChange = () => {
      const locked = document.pointerLockElement === el;
      if (!locked && hadLock) setView("orbit");
      hadLock = locked;
    };

    const touchAction = el.style.touchAction;
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    document.addEventListener("pointerlockchange", lockChange);
    lock();
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.removeEventListener("pointerlockchange", lockChange);
      el.style.touchAction = touchAction;
      hadLock = false;
      if (document.pointerLockElement === el) document.exitPointerLock();
    };
  }, [view, el]);

  return null;
}

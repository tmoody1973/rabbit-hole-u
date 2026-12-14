import { useEffect } from "react";
import { select, setTouring, useApp } from "../state/store";
import { TOUR_ORDER, TOUR_STOP_MS } from "../state/tour";

// Anything that counts as the visitor taking over.
const INPUTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

/**
 * C4: while `touring`, open the six buildings in turn, 15 s apiece (about 90 s). Opening one flies the camera to it
 * (a cut under reduced motion, which CameraRig already honours) and shows its panel. Any input, or the Stop button,
 * ends it where it stands; running out ends it with the panel closed. Renders nothing.
 */
export function GuidedTour() {
  const touring = useApp((s) => s.touring);
  useEffect(() => {
    if (!touring) return;
    let stop = 0;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      if (stop >= TOUR_ORDER.length) {
        select(null);
        setTouring(false);
        return;
      }
      select(TOUR_ORDER[stop++]);
      timer = setTimeout(next, TOUR_STOP_MS);
    };
    // Held keys from the press that started it must not end it at once.
    const end = (e: Event) => {
      if (e instanceof KeyboardEvent && e.repeat) return;
      // The Stop button toggles the tour itself; ending it here too would let its click start it again.
      if ((e.target as Element | null)?.closest?.("[data-tour-toggle]")) return;
      setTouring(false);
    };
    next();
    INPUTS.forEach((t) => window.addEventListener(t, end, { capture: true, passive: true }));
    return () => {
      clearTimeout(timer);
      INPUTS.forEach((t) => window.removeEventListener(t, end, { capture: true }));
    };
  }, [touring]);
  return null;
}

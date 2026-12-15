import { useRef, useState, type PointerEvent, type ReactNode } from "react";

export type Snap = "peek" | "half" | "full";
const ORDER: Snap[] = ["peek", "half", "full"];
const PEEK_PX = 128; // handle and the title row
const CLOSE_PX = 90; // dragging this far below the peek position dismisses the sheet

/** Sheet height in px at each position for a viewport `vh` tall: a peek strip, half the screen, nearly all of it. */
export const snapHeights = (vh: number): Record<Snap, number> => ({ peek: PEEK_PX, half: Math.round(vh * 0.52), full: Math.round(vh - 72) });

/** Where a drag ends: the nearest position to the released height, or null (close) when pulled well below the peek. */
export function settle(height: number, vh: number): Snap | null {
  const h = snapHeights(vh);
  if (height < h.peek - CLOSE_PX) return null;
  return ORDER.reduce((best, s) => (Math.abs(h[s] - height) < Math.abs(h[best] - height) ? s : best), "half" as Snap);
}

/**
 * M7: a phone panel with three positions, peek, half and full. The handle drags between them (and Enter or a tap steps
 * to the next one), and the sheet only covers its own height, so the campus above it stays tappable.
 */
export function BottomSheet({
  id,
  labelledBy,
  tone,
  onClose,
  header,
  children,
}: {
  id: string;
  labelledBy: string;
  tone: string;
  onClose: () => void;
  header: ReactNode;
  children: ReactNode;
}) {
  const [snap, setSnap] = useState<Snap>("half");
  const [drag, setDrag] = useState<{ y0: number; h0: number; dy: number } | null>(null);
  const moved = useRef(false);
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const heights = snapHeights(vh);
  const height = drag ? Math.max(40, Math.min(heights.full, drag.h0 - drag.dy)) : heights[snap];

  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    moved.current = false;
    setDrag({ y0: e.clientY, h0: heights[snap], dy: 0 });
  };
  const move = (e: PointerEvent) =>
    setDrag((d) => {
      if (!d) return d;
      if (Math.abs(e.clientY - d.y0) > 6) moved.current = true;
      return { ...d, dy: e.clientY - d.y0 };
    });
  const up = () => {
    if (!drag) return;
    if (moved.current) {
      const to = settle(drag.h0 - drag.dy, vh);
      if (to === null) onClose();
      else setSnap(to);
    }
    setDrag(null);
  };
  const step = () => setSnap((s) => ORDER[(ORDER.indexOf(s) + 1) % ORDER.length]);

  return (
    <aside
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={labelledBy}
      data-sheet="true"
      data-snap={snap}
      style={{ height, transition: drag ? "none" : "height 180ms ease-out" }}
      className="fixed inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-3xl border-2 border-b-0 border-ink bg-[#faf3e6] shadow-xl"
    >
      <div className={`${tone} shrink-0`}>
        <button
          type="button"
          data-sheet-handle
          aria-label={`Resize panel, now ${snap}`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setDrag(null)}
          onClick={(e) => {
            // A real click with no pointer drag (keyboard Enter or Space) steps to the next position.
            if (e.detail === 0) step();
          }}
          className="flex min-h-11 w-full cursor-grab touch-none items-center justify-center"
        >
          <span className="h-1.5 w-12 rounded-full bg-paper/60" />
        </button>
        {header}
      </div>
      <div data-sheet-body className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-5 pt-4 pb-[max(1.25rem,var(--sab))]">
        {children}
      </div>
    </aside>
  );
}

import { Button } from "@heroui/react";
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { RequestState } from "../shared/api";
import { focusGuard, getState } from "../state/store";
import { useSheet } from "./useSheet";

const TONE = { ink: "bg-ink", teal: "bg-teal", brick: "bg-brick", violet: "bg-violet", slate: "bg-slate", green: "bg-green", trophy: "bg-[#7A5A07]" } as const;

/** Id of the building panel; the keyboard buttons point `aria-controls` at it. */
export const PANEL_ID = "rhu-panel";
const SWIPE_CLOSE_PX = 80;

/**
 * Building panel: a 34rem right-hand aside on desktop, a 60%-height bottom sheet (drag handle, swipe down or Close
 * to dismiss) on phones. Non-modal dialog: focus moves in on open, Escape closes, focus returns to whatever opened it
 * (the hidden building button, or the About link).
 */
export function PanelShell({
  title,
  eyebrow,
  subtitle,
  tone = "teal",
  onClose,
  children,
  id = PANEL_ID,
  restoreFocus,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  tone?: keyof typeof TONE;
  onClose: () => void;
  children: ReactNode;
  id?: string;
  /** Where focus goes on close when the opener is not the focused element (Safari does not focus clicked buttons). */
  restoreFocus?: () => HTMLElement | null;
}) {
  const sheet = useSheet();
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const restore = useRef(restoreFocus);
  restore.current = restoreFocus;
  const [drag, setDrag] = useState<{ y0: number; dy: number } | null>(null);

  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const building = getState().selected;
    heading.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        // Claim the key: in a walking view the same press must close the panel only, not also leave the view.
        e.preventDefault();
        close.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const target =
        restore.current?.() ??
        (prev?.isConnected ? prev : null) ??
        (building ? document.querySelector<HTMLElement>(`[data-building="${building}"]`) : null);
      focusGuard.restoring = true;
      target?.focus();
      focusGuard.restoring = false;
    };
  }, []);

  const onDown = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ y0: e.clientY, dy: 0 });
  };
  const onMove = (e: PointerEvent) => setDrag((d) => (d ? { ...d, dy: Math.max(0, e.clientY - d.y0) } : d));
  const onUp = () => {
    if (drag && drag.dy > SWIPE_CLOSE_PX) close.current();
    setDrag(null);
  };

  const place = sheet
    ? "inset-x-0 bottom-0 h-[60dvh] rounded-t-3xl border-x-0 border-b-0"
    : "inset-y-3 right-3 w-[min(34rem,calc(100vw-1.5rem))] rounded-3xl";
  return (
    <aside
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      data-sheet={sheet}
      style={sheet && drag ? { transform: `translateY(${drag.dy}px)`, transition: "none" } : undefined}
      className={`fixed z-20 flex flex-col overflow-hidden border-2 border-ink bg-[#faf3e6] shadow-xl ${place}`}
    >
      {sheet && (
        <div
          data-sheet-handle
          aria-hidden="true"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => setDrag(null)}
          className={`${TONE[tone]} flex shrink-0 cursor-grab touch-none justify-center pt-2 pb-1`}
        >
          <span className="h-1.5 w-12 rounded-full bg-paper/60" />
        </div>
      )}
      <header className={`${TONE[tone]} flex items-start justify-between gap-4 px-6 py-5 text-paper`}>
        <div>
          {eyebrow && <p className="text-xs font-bold tracking-wide text-gold uppercase">{eyebrow}</p>}
          <h2 id={titleId} ref={heading} tabIndex={-1} className="font-heading text-2xl font-bold outline-none">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-sm opacity-90">{subtitle}</p>}
        </div>
        <Button isIconOnly aria-label="Close panel" variant="secondary" className="rounded-full" onPress={onClose}>
          ×
        </Button>
      </header>
      <div className="grid flex-1 content-start gap-4 overflow-y-auto px-6 py-5">{children}</div>
    </aside>
  );
}

/** Loading, error (always a readable message, never blank) or data. */
export function AsyncBody<T>({ state, children }: { state: RequestState<T>; children: (data: T) => ReactNode }) {
  if (state.status === "loading") return <p className="text-slate" role="status">Pulling the files…</p>;
  if (state.status === "error")
    return (
      <p role="alert" className="rounded-2xl border border-red/40 bg-red/10 px-4 py-3 text-ink">
        {state.error}
      </p>
    );
  return <>{children(state.data)}</>;
}

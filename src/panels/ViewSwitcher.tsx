import type { KeyboardEvent } from "react";
import { setView, useApp, type ViewMode } from "../state/store";

const MODES: { id: ViewMode; label: string }[] = [
  { id: "orbit", label: "Orbit" },
  { id: "walk", label: "Walk with Tabs" },
  { id: "first", label: "First person" },
];

const HINT: Record<ViewMode, string> = {
  orbit: "",
  walk: "W / S walk, A / D turn. Walk up to a door to go in. Esc for Orbit.",
  first: "Move with WASD, look with the mouse (or drag). Esc for Orbit.",
};

/** X2: the three ways to see the campus. Escape from either walking view returns to Orbit. */
export function ViewSwitcher() {
  const view = useApp((s) => s.view);
  // A radiogroup: arrows move the choice (and focus) between the three, and only the checked one is in the tab order.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation(); // the walking views read arrows as movement: this press only moves the choice
    const next = MODES[(MODES.findIndex((m) => m.id === view) + d + MODES.length) % MODES.length];
    setView(next.id);
    e.currentTarget.querySelector<HTMLElement>(`[data-view="${next.id}"]`)?.focus();
  };
  return (
    <div className="pointer-events-none fixed top-24 left-1/2 z-20 md:top-auto md:bottom-4 flex -translate-x-1/2 flex-col items-center gap-2">
      <div role="radiogroup" aria-label="View" onKeyDown={onKey} className="pointer-events-auto flex rounded-full border-2 border-ink bg-paper p-1 shadow-lg">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={view === m.id}
            tabIndex={view === m.id ? 0 : -1}
            data-view={m.id}
            onClick={() => setView(m.id)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap md:px-4 ${view === m.id ? "bg-ink text-paper" : "text-ink hover:bg-ink/10"}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      {view !== "orbit" && <p className="hidden rounded-full bg-ink/80 px-3 py-1 text-xs text-paper md:block">{HINT[view]}</p>}
    </div>
  );
}

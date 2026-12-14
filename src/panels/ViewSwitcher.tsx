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
  return (
    <div className="pointer-events-none fixed top-24 left-1/2 z-20 md:top-auto md:bottom-4 flex -translate-x-1/2 flex-col items-center gap-2">
      <div role="radiogroup" aria-label="View" className="pointer-events-auto flex rounded-full border-2 border-ink bg-paper p-1 shadow-lg">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={view === m.id}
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

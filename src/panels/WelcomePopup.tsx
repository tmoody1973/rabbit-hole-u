import { useEffect, useId, useRef } from "react";
import { safeStorage } from "../shared/safeStorage";
import { HOWARD_LINE } from "./AboutPanel";
import { SEAL_ALT, SEAL_WEB } from "./seal";

export const WELCOME_KEY = "rhu.welcome.seen";

/**
 * Show the welcome on a plain first visit only: not on a shared transcript (App never renders this there), not on
 * an embed or a visitor-campus deep link (any query string that names one), and not again once seen.
 */
export function shouldWelcome(search: string = globalThis.location?.search ?? ""): boolean {
  const q = new URLSearchParams(search);
  if (q.has("embed") || q.has("campus") || q.has("c") || q.has("visitor")) return false;
  return safeStorage.get(WELCOME_KEY) === null;
}
export const markWelcomeSeen = () => safeStorage.set(WELCOME_KEY, "1");

const BULLETS = [
  "A year in review as a 3D campus: six buildings plus a bookstore.",
  "Ask the radio station questions by text or voice and get a page that cites its sources. A thesis committee of AI models from different providers, via the Netlify AI Gateway, votes on each degree.",
  "Enroll with a GitHub username to get your own campus.",
];
const BTN = "min-h-11 rounded-full px-5 py-2 text-sm font-bold";

/** Modal welcome: focus moves in, Tab stays inside, Escape or a backdrop click closes, focus returns to the opener. */
export function WelcomePopup({ onClose, onTour, onAsk }: { onClose: () => void; onTour: () => void; onAsk: () => void }) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("button")?.focus();
    return () => opener?.focus?.();
  }, []);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab") return;
    const f = [...(box.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  return (
    <div data-welcome-backdrop className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 md:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={key}
        className="grid max-h-[92dvh] w-full gap-4 overflow-y-auto rounded-t-3xl border-2 border-ink bg-paper px-5 pt-5 pb-[max(1.25rem,var(--sab))] shadow-xl md:max-w-lg md:rounded-3xl md:pb-5"
      >
        <div className="flex items-center gap-4">
          <img src={SEAL_WEB} alt={SEAL_ALT} width={96} height={96} className="size-20 shrink-0 rounded-full md:size-24" />
          <div>
            <h2 id={titleId} className="font-heading text-3xl leading-tight font-bold">Rabbit Hole U</h2>
            <p className="text-sm font-semibold text-teal">Class of 2026 · Tarik Moody</p>
          </div>
        </div>
        <p className="text-sm text-slate">{HOWARD_LINE}</p>
        <ul className="grid list-disc gap-1.5 pl-5 text-sm">{BULLETS.map((b) => <li key={b}>{b}</li>)}</ul>
        <div className="grid gap-2 md:grid-cols-3">
          <button type="button" className={`${BTN} bg-ink text-paper`} onClick={onTour}>Start the 90-second tour</button>
          <button type="button" className={`${BTN} border-2 border-ink text-ink`} onClick={onAsk}>Ask the station</button>
          <button type="button" className={`${BTN} border-2 border-ink text-ink`} onClick={onClose}>Explore on my own</button>
        </div>
      </div>
    </div>
  );
}

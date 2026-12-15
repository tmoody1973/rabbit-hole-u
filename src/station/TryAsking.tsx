import { STARTERS } from "./stationData";

const CHIP = "min-h-11 rounded-full border-2 border-ink bg-paper px-4 text-left text-sm font-bold hover:bg-ink/5";

/** U9: three starters beside the request box. Two ask a question, one starts the countdown. Hidden under 640 px. */
export function TryAsking({ onAsk, onCountdown }: { onAsk(q: string): void; onCountdown(): void }) {
  return (
    <section aria-label="Try asking" className="grid gap-2 max-sm:hidden sm:grid">
      <h4 className="text-xs font-bold tracking-wide text-slate uppercase">Try asking</h4>
      <div className="flex flex-wrap gap-2">
        {STARTERS.map((q) => (
          <button key={q} type="button" className={CHIP} onClick={() => onAsk(q)}>
            {q}
          </button>
        ))}
        <button type="button" className={`${CHIP} border-red bg-[#FFE2D9]`} onClick={onCountdown}>
          Play the year-end countdown
        </button>
      </div>
    </section>
  );
}

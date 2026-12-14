import { clock, useAudio } from "./audio";
import { SpeedSelect } from "./EpisodePlayer";

const BTN = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-ink px-2.5 text-sm font-bold hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * The persistent bar (M5). It renders only while an episode is loaded, outside any building panel, so opening and
 * closing panels never touches the <audio> element. Desktop: bottom-left (the Ask bar and view switcher sit bottom
 * centre, the stats strip is in the header, panels open on the right). Phone: a compact bar under the header (speed
 * lives on the episode card there), since the bottom of the screen belongs to the sheet.
 */
export function MiniPlayer() {
  const a = useAudio();
  if (!a.source) return null;
  const held = a.ducks.length > 0;
  return (
    <section
      aria-label="Now playing"
      className="pointer-events-auto fixed top-[4.5rem] right-3 left-3 z-20 flex items-center gap-1.5 rounded-2xl border-2 border-ink bg-paper px-2 py-1 shadow-lg md:top-auto md:right-auto md:bottom-4 md:left-4 md:w-[26rem] md:gap-2"
    >
      <button type="button" className={`${BTN} bg-ink text-paper hover:bg-ink/90`} aria-label={a.playing ? "Pause" : "Play"} onClick={() => (a.playing ? a.pause() : a.resume())}>
        {a.playing ? "❚❚" : "▶"}
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold" title={a.source.title}>
          {a.source.title}
        </p>
        <p className="truncate text-xs text-slate tabular-nums" aria-live="off">
          {held ? "Paused while something else plays" : a.error ?? `${a.source.artist ?? "Episode"} · ${clock(a.time)}${a.duration ? ` / ${clock(a.duration)}` : ""}`}
        </p>
      </div>
      <button type="button" className={BTN} aria-label="Back 15 seconds" onClick={() => a.skip(-15)}>
        −15
      </button>
      <button type="button" className={BTN} aria-label="Forward 15 seconds" onClick={() => a.skip(15)}>
        +15
      </button>
      <span className="max-md:hidden">
        <SpeedSelect rate={a.rate} />
      </span>
      <button type="button" className={BTN} aria-label="Close player" onClick={() => a.close()}>
        ✕
      </button>
    </section>
  );
}

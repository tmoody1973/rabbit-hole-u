import { PHONE } from "../scene/kit";
import { useApp } from "../state/store";
import { clock, useAudio } from "./audio";
import { SpeedSelect } from "./EpisodePlayer";

const COARSE = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
const BTN = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-ink px-2.5 text-sm font-bold hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * The persistent bar (M5). It renders only while an episode is loaded, outside any building panel, so opening and
 * closing panels never touches the <audio> element. Desktop: bottom-left, above the view switcher below xl,
 * above the touch stick in walking views on touch screens; the stats strip is in the header and panels open on the
 * right. Phone: a compact bar just under the view switcher (the bottom belongs to the sheet).
 */
export function MiniPlayer() {
  const a = useAudio();
  const view = useApp((s) => s.view);
  const panelOpen = useApp((s) => s.selected !== null);
  if (!a.source) return null;
  const held = a.ducks.length > 0;
  // Bottom-left is the touch stick's spot in the walking views on touch screens; sit above it there. Below xl the
  // view switcher (bottom centre) is close, so the bar rides above it; from xl up they sit side by side.
  // With a building panel open (34rem on the right) the bar shrinks to the space left of it and sheds its extras.
  const squeeze = panelOpen ? "md:max-[1023px]:hidden" : "";
  const lift = view !== "orbit" && (PHONE || COARSE) ? "md:bottom-40" : "md:bottom-[4.5rem] xl:bottom-4";
  return (
    <section
      aria-label="Now playing"
      className={`pointer-events-auto fixed inset-x-3 top-[9.5rem] z-20 flex items-center gap-1.5 rounded-2xl border-2 border-ink bg-paper px-2 py-1 shadow-lg md:inset-x-auto md:top-auto md:left-4 md:gap-2 ${lift} ${panelOpen ? "md:w-[clamp(14rem,calc(100vw-36.5rem),26rem)]" : "md:w-[26rem]"}`}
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
      <button type="button" className={`${BTN} ${squeeze}`} aria-label="Back 15 seconds" onClick={() => a.skip(-15)}>
        −15
      </button>
      <button type="button" className={`${BTN} ${squeeze}`} aria-label="Forward 15 seconds" onClick={() => a.skip(15)}>
        +15
      </button>
      <span className={panelOpen ? "max-md:hidden max-[1179px]:hidden" : "max-md:hidden"}>
        <SpeedSelect rate={a.rate} />
      </span>
      <button type="button" className={BTN} aria-label="Close player" onClick={() => a.close()}>
        ✕
      </button>
    </section>
  );
}

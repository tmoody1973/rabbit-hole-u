import { safeEpisodeUrl, safeUrl } from "../openui/safeUrl";
import type { Item } from "../shared/types";
import { RATES, clock, setRate, useAudio, type AudioSource, type Rate } from "./audio";

const BTN = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-ink px-3 text-sm font-bold hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2";

/** The playable source for an episode item, or null when its feed gave no direct audio file (then it is a link-out). */
export function episodeSource(item: Pick<Item, "title" | "meta">): AudioSource | null {
  const src = safeEpisodeUrl(item.meta.audio_url ?? item.meta.audioUrl);
  if (!src) return null; // no file, or a host we will not play from: the card links out instead
  const show = typeof item.meta.show === "string" ? item.meta.show : undefined;
  return { src, title: item.title, artist: show };
}

const hostLabel = (url: string): string => {
  const h = new URL(url).hostname;
  return h.endsWith("mixcloud.com") ? "Mixcloud" : h.endsWith("prx.org") ? "PRX" : h.replace(/^www\./, "");
};

/** "Listen on <source>" for an episode that cannot play in the page. */
export function ListenLink({ url }: { url: unknown }) {
  const href = safeUrl(url);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`${BTN} px-4`}>
      Listen on {hostLabel(href)}
    </a>
  );
}

/** Playback speed picker, shared by the card and the mini-player. */
export function SpeedSelect({ rate, label = "Playback speed" }: { rate: Rate; label?: string }) {
  return (
    <select
      aria-label={label}
      value={rate}
      onChange={(e) => setRate(Number(e.target.value) as Rate)}
      className="min-h-11 rounded-full border-2 border-ink bg-paper px-2 text-sm font-bold"
    >
      {RATES.map((r) => (
        <option key={r} value={r}>
          {r}×
        </option>
      ))}
    </select>
  );
}

/** Episode card (M3): play, seek bar, skip 15 s and speed. Items without a direct audio file get a link-out. */
export function EpisodePlayer({ item }: { item: Pick<Item, "title" | "url" | "meta"> }) {
  const a = useAudio();
  const source = episodeSource(item);
  const duration = typeof item.meta.duration === "string" ? item.meta.duration : null;
  const mine = !!source && a.source?.src === source.src;
  const playing = mine && a.playing;
  return (
    <article aria-label={item.title} className="grid gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
      <h5 className="m-0 font-heading text-base leading-snug font-bold">{item.title}</h5>
      {typeof item.meta.show === "string" && (
        <p className="text-xs text-slate">
          {item.meta.show}
          {duration ? ` · ${duration}` : ""}
        </p>
      )}
      {!source ? (
        <div>
          <ListenLink url={item.url} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={`${BTN} bg-ink text-paper hover:bg-ink/90`} aria-label={playing ? `Pause ${item.title}` : `Play ${item.title}`} onClick={() => (playing ? a.pause() : a.play(source))}>
              {playing ? "Pause" : "Play"}
            </button>
            <button type="button" className={BTN} aria-label="Back 15 seconds" disabled={!mine} onClick={() => a.skip(-15)}>
              −15
            </button>
            <button type="button" className={BTN} aria-label="Forward 15 seconds" disabled={!mine} onClick={() => a.skip(15)}>
              +15
            </button>
            <SpeedSelect rate={a.rate} />
          </div>
          <SeekBar enabled={mine} time={a.time} duration={a.duration} />
          {mine && a.error && (
            <p role="alert" className="text-xs text-red">
              {a.error} <ListenLink url={item.url} />
            </p>
          )}
        </>
      )}
    </article>
  );
}

/** Seek slider; arrow keys step 1 s natively (so the last second is reachable). */
export function SeekBar({ enabled, time, duration }: { enabled: boolean; time: number; duration: number }) {
  const a = useAudio();
  return (
    <div className="flex items-center gap-2 text-xs tabular-nums text-slate">
      <span aria-hidden="true">{clock(enabled ? time : 0)}</span>
      <input
        type="range"
        aria-label="Seek"
        aria-valuetext={`${clock(time)} of ${clock(duration)}`}
        min={0}
        max={Math.max(1, Math.floor(duration))}
        step={1}
        value={Math.min(Math.floor(time), Math.max(1, Math.floor(duration)))}
        disabled={!enabled || !duration}
        onChange={(e) => a.seek(Number(e.target.value))}
        className="h-11 min-w-0 flex-1 accent-teal"
      />
      <span aria-hidden="true">{duration ? clock(duration) : "–:––"}</span>
    </div>
  );
}

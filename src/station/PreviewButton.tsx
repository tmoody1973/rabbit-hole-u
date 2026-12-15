import { useRef, useState } from "react";
import { safeMediaUrl, safeUrl } from "../openui/safeUrl";
import { playPreviewThen, primePreview } from "./audio";
import { resolvePreview, searchUrl, type PreviewTrack } from "./preview";

const BTN = "inline-flex min-h-11 items-center justify-center rounded-full border-2 border-ink px-3 text-sm font-bold hover:bg-ink/5";

type State = "idle" | "looking" | "missing" | "tap";

/**
 * One 30-second preview with Apple Music attribution and a full-track link (S6). A stored preview plays at once
 * through the audio seam. Without one, `lazy` offers a MusicKit lookup on press; when that finds nothing (or the
 * music token is not configured) only the search link remains. The tap primes the preview element so a play()
 * that follows the async lookup is still allowed on iOS Safari; if a browser refuses anyway, one more tap plays.
 */
export function PreviewButton({ track, fullUrl, lazy = false }: { track: PreviewTrack; fullUrl?: string | null; lazy?: boolean }) {
  const [state, setState] = useState<State>("idle");
  const found = useRef<string | null>(null);
  const stored = safeMediaUrl(track.previewUrl);
  const search = searchUrl(track);
  const full = safeUrl(fullUrl ?? "") ?? safeUrl(search);
  const searchLink = (
    <a href={safeUrl(search)} target="_blank" rel="noreferrer" className={BTN}>
      Find on Apple Music
    </a>
  );
  if (!stored && (!lazy || state === "missing")) return searchLink;

  const playUrl = (url: string) => {
    const h = playPreviewThen(url, (why) => {
      if (why === "failed") setState("tap");
    });
    setState(h ? "idle" : "missing");
  };
  const press = async () => {
    primePreview();
    const url = stored ?? found.current;
    if (url) return playUrl(url);
    setState("looking");
    const r = await resolvePreview(track);
    if ("url" in r) {
      found.current = r.url;
      playUrl(r.url);
    } else setState("missing");
  };
  const playable = !!(stored ?? found.current);
  const label = state === "looking" ? "Finding…" : state === "tap" ? "Tap again to play" : playable ? "▶ Preview" : "Find a preview";
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        className={BTN}
        disabled={state === "looking"}
        aria-label={playable ? `Play 30-second preview of ${track.title}` : `Look up preview of ${track.title}`}
        onClick={() => void press()}
      >
        {label}
      </button>
      {!stored && searchLink}
      <span className="text-xs text-slate">
        Preview from Apple Music
        {full && (
          <>
            {" · "}
            <a href={full} target="_blank" rel="noreferrer" className="font-bold underline">
              Full track
            </a>
          </>
        )}
      </span>
    </span>
  );
}

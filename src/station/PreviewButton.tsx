import { useState } from "react";
import { safeMediaUrl, safeUrl } from "../openui/safeUrl";
import { audio } from "../shared/audio";
import { resolvePreview, searchUrl, type PreviewTrack } from "./preview";

const BTN = "inline-flex min-h-11 items-center justify-center rounded-full border-2 border-ink px-3 text-sm font-bold hover:bg-ink/5";

/**
 * One 30-second preview with Apple Music attribution and a full-track link (S6). A stored preview plays at once
 * through the audio seam. Without one, `lazy` tries the MusicKit lookup on press; otherwise (or when that finds
 * nothing, e.g. the music token is not configured) the track is a search link, not a player.
 */
export function PreviewButton({ track, fullUrl, lazy = false }: { track: PreviewTrack; fullUrl?: string | null; lazy?: boolean }) {
  const [state, setState] = useState<"idle" | "looking" | "missing">("idle");
  const stored = safeMediaUrl(track.previewUrl);
  const search = searchUrl(track);
  const full = safeUrl(fullUrl ?? "") ?? safeUrl(search);
  const searchLink = (
    <a href={safeUrl(search)} target="_blank" rel="noreferrer" className={BTN}>
      Find on Apple Music
    </a>
  );
  if (!stored && (!lazy || state === "missing")) return searchLink;
  const press = async () => {
    if (stored) return audio.play(stored);
    setState("looking");
    const r = await resolvePreview(track);
    if ("url" in r) {
      setState("idle");
      audio.play(r.url);
    } else setState("missing");
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" className={BTN} disabled={state === "looking"} aria-label={`Play 30-second preview of ${track.title}`} onClick={() => void press()}>
        {state === "looking" ? "Finding…" : "▶ Preview"}
      </button>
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

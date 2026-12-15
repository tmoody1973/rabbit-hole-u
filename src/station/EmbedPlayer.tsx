import { useEffect, useRef, useState } from "react";
import { audio } from "../shared/audio";

/**
 * A third-party player (Spotify, Mixcloud). The iframe loads only on press. It cannot be paused from outside, so it
 * registers with the audio seam as a foreign source: a lecture, a preview or an episode starting removes it, and while
 * it is open the station episode is held. A close button lets the listener put it away.
 */
export function EmbedPlayer({ src, title, openLabel, buttonText, height }: { src: string; title: string; openLabel: string; buttonText: string; height: number }) {
  const [open, setOpen] = useState(false);
  const release = useRef<(() => void) | null>(null);
  const stop = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    release.current = audio.claim(stop);
    return () => {
      release.current?.();
      release.current = null;
    };
  }, [open]);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={openLabel} className="min-h-11 rounded-full border-2 border-ink px-4 text-sm font-bold hover:bg-ink/5">
        {buttonText}
      </button>
    );
  return (
    <div className="grid gap-1">
      <iframe
        title={title}
        src={src}
        width="100%"
        height={height}
        allow="encrypted-media; clipboard-write"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        referrerPolicy="strict-origin-when-cross-origin"
        loading="lazy"
        className="rounded-xl border-0"
      />
      <button type="button" onClick={stop} aria-label={`Close player: ${title}`} className="min-h-11 w-fit rounded-full border-2 border-ink px-4 text-sm font-bold hover:bg-ink/5">
        Close player
      </button>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { audio } from "../shared/audio";

/**
 * A saved Spotify episode (M4). The iframe loads only on press. It cannot be paused from outside, so it registers
 * with the audio seam as a foreign source: a lecture, a preview or an episode starting removes it, and while it is
 * open the station episode is held.
 */
export function SpotifyEmbed({ id, title }: { id: string; title: string }) {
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
      <button type="button" onClick={() => setOpen(true)} aria-label={`Play ${title} on Spotify`} className="min-h-11 rounded-full border-2 border-ink px-4 text-sm font-bold hover:bg-ink/5">
        ▶ Play on Spotify
      </button>
    );
  return (
    <iframe
      title={`Spotify player: ${title}`}
      src={`https://open.spotify.com/embed/episode/${id}`}
      width="100%"
      height="152"
      allow="encrypted-media; autoplay; clipboard-write"
      loading="lazy"
      className="rounded-xl border-0"
    />
  );
}

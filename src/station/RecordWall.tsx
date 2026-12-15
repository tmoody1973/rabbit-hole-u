import type { Item } from "../shared/types";
import { PreviewButton } from "./PreviewButton";

const SHOWN = 12;
const rankOf = (i: Item) => {
  const r = (i.meta.top_ranges as { long_term?: number } | undefined)?.long_term;
  return typeof r === "number" ? r : Infinity;
};
const is = (i: Item, s: string) => (i.source as string) === s;

/**
 * The record wall (S6): the year's top songs, from Spotify's top-tracks snapshot ranked by its long-term list
 * (Apple Music Replay returned a 400, so there is no Replay data to draw on). Previews are 30-second Apple Music
 * clips: a lookup by artist and title on press (MusicKit), or an Apple Music search link when none is available.
 */
export function RecordWall({ items }: { items: Item[] }) {
  const tracks = items.filter((i) => is(i, "spotify_track") && rankOf(i) !== Infinity).sort((a, b) => rankOf(a) - rankOf(b)).slice(0, SHOWN);
  const artists = items.filter((i) => is(i, "spotify_artist") && rankOf(i) !== Infinity).sort((a, b) => rankOf(a) - rankOf(b)).slice(0, 8);
  if (!tracks.length && !artists.length) return <p className="text-sm text-slate"><b>Off the air.</b> No top songs on file.</p>;
  return (
    <div className="grid gap-3">
      <ol className="m-0 grid list-none gap-2 p-0">
        {tracks.map((t) => {
          const artist = typeof t.meta.artist === "string" ? t.meta.artist : "";
          const title = artist && t.title.startsWith(`${artist} - `) ? t.title.slice(artist.length + 3) : t.title;
          return (
            <li key={t.id} className="grid gap-1 rounded-xl border border-[#D9CBAA] px-3 py-2 text-sm">
              <span><b>{title}</b> <span className="text-slate">{artist}</span></span>
              <PreviewButton track={{ artist, title, previewUrl: null }} lazy />
            </li>
          );
        })}
      </ol>
      {artists.length > 0 && <p className="m-0 text-sm"><b>Top artists:</b> {artists.map((a) => a.title).join(", ")}</p>}
    </div>
  );
}

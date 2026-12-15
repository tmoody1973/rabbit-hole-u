import { EmbedPlayer } from "./EmbedPlayer";

/** "/user/show/" from an https www.mixcloud.com show URL, or undefined. Only the path is kept, so nothing else rides along. */
export function mixcloudFeed(u: unknown): string | undefined {
  if (typeof u !== "string") return undefined;
  let url: URL;
  try {
    url = new URL(u.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.hostname !== "www.mixcloud.com" || url.username || url.password) return undefined;
  const m = /^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.%-]+)\/?$/.exec(url.pathname);
  return m ? `/${m[1]}/${m[2]}/` : undefined;
}

/**
 * A Rhythm Lab Radio episode played in full in the page through Mixcloud's widget (M3: the show has no public RSS
 * feed, so Mixcloud is the only public source). Nothing renders without a usable Mixcloud URL, and the Listen on link
 * beside it stays.
 */
export function MixcloudEmbed({ url, title }: { url: unknown; title: string }) {
  const feed = mixcloudFeed(url);
  if (!feed) return null;
  return (
    <EmbedPlayer
      src={`https://www.mixcloud.com/widget/iframe/?hide_cover=1&feed=${encodeURIComponent(feed)}`}
      title={`Mixcloud player: ${title}`}
      openLabel={`Play ${title} on Mixcloud`}
      buttonText="▶ Play on Mixcloud"
      height={120}
    />
  );
}

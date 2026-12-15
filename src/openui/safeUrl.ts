// Model-written URLs reach href, <img> and the audio controller; only https and (for media) known hosts get through.

/**
 * Apple's artwork and preview CDNs and Spotify's image CDN: the hosts a model-written page may load media from.
 * `*.x` matches any subdomain of x, not x itself.
 */
export const MEDIA_HOSTS = ["*.mzstatic.com", "*.itunes.apple.com", "i.scdn.co", "*.scdn.co", "p.scdn.co"] as const;

/**
 * Where This Bites episodes play from (the stored RSS enclosure is a podtrac redirect to PRX's dovetail CDN). Kept
 * apart from MEDIA_HOSTS because dts.podtrac.com is an open redirector: only episodes built from our own stored
 * meta.audio_url may use it, never a URL a model wrote into a page.
 */
export const EPISODE_MEDIA_HOSTS = ["dts.podtrac.com", "*.prxu.org"] as const;

const hostOk = (host: string, hosts: readonly string[]) =>
  hosts.some((h) => (h.startsWith("*.") ? host.endsWith(h.slice(1)) : host === h));

/**
 * The normalized URL when `u` is `https:` with no userinfo (and, when `hosts` is given, on an allowed host or the
 * page's own origin); otherwise undefined. Callers render text only for undefined.
 */
export function safeUrl(u: unknown, hosts?: readonly string[], origin: string | undefined = globalThis.location?.origin): string | undefined {
  if (typeof u !== "string" || /[\s\u0000-\u001f]/.test(u.trim()) || !u.trim()) return undefined;
  const s = u.trim();
  let url: URL;
  try {
    // Same-origin path ("/x") is only meaningful for media; plain links must be absolute.
    url = hosts && /^\/(?!\/)/.test(s) && origin ? new URL(s, origin) : new URL(s);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.username || url.password) return undefined;
  // Punycode labels (xn--) are unicode lookalikes; the CDNs above never use them.
  if (hosts && url.hostname.includes("xn--")) return undefined;
  if (hosts && !hostOk(url.hostname, hosts) && url.origin !== origin) return undefined;
  return url.href;
}

/** Artwork and preview audio. */
export const safeMediaUrl = (u: unknown) => safeUrl(u, MEDIA_HOSTS);

/** An episode's audio file: only from the stored feed enclosure, never from model-written text. */
export const safeEpisodeUrl = (u: unknown) => safeUrl(u, EPISODE_MEDIA_HOSTS);

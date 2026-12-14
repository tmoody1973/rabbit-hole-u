/** `/t/<pageId>` is a shared transcript (netlify.toml serves the app shell for it); anything else is the campus. */
export function transcriptIdFromPath(path: string): string | null {
  const m = /^\/t\/([^/]+)\/?$/.exec(path);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

/** The shared transcript this load was opened on, if any. Read once: the path does not change inside the app. */
export const sharedTranscriptId = (): string | null => transcriptIdFromPath(globalThis.location?.pathname ?? "/");

/** A transcript is its own page (and its own link), so this is a real navigation. */
export const openTranscript = (pageId: string) => globalThis.location.assign(`/t/${encodeURIComponent(pageId)}`);

/** `/t/<pageId>` is a shared transcript (netlify.toml serves the app shell for it); anything else is the campus. */
export function transcriptIdFromPath(path: string): string | null {
  // Page ids are short URL-safe tokens; anything else (encoded slashes, dots, spaces) is not a transcript link.
  return /^\/t\/([A-Za-z0-9_-]{1,64})\/?$/.exec(path)?.[1] ?? null;
}

/** The shared transcript this load was opened on, if any. Read once: the path does not change inside the app. */
export const sharedTranscriptId = (): string | null => transcriptIdFromPath(globalThis.location?.pathname ?? "/");

/** A transcript is its own page (and its own link), so this is a real navigation. */
export const openTranscript = (pageId: string) => globalThis.location.assign(`/t/${encodeURIComponent(pageId)}`);

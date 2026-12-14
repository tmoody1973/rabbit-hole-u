import { collectItemIds, parsePage } from "./page";

/** Every itemId a page shows, deduplicated, in document order. Empty if the page does not parse. */
export function extractItemIds(openui: string): string[] {
  const { root } = parsePage(openui);
  return root ? [...new Set(collectItemIds(root))] : [];
}

/** ok only when every itemId on the page came from retrieval (`allowed`). */
export function checkCitations(openui: string, allowed: Set<string>): { ok: boolean; unknown: string[] } {
  const unknown = extractItemIds(openui).filter((id) => !allowed.has(id));
  return { ok: unknown.length === 0, unknown };
}

import type { Config, Context } from "@netlify/edge-functions";
import { campusIdForPage, cleanId, injectMeta, loadCard, metaFor, type Sql } from "../edge-lib/card.ts";

// GET /t/<pageId>: serve the app shell with og:title / og:description / og:image for that page's campus injected,
// so a pasted link previews as the campus's degree card. Fails open: any problem serves the plain page.
export default async (req: Request, context: Context): Promise<Response> => {
  const res = await context.next();
  if (req.method !== "GET" || !res.ok || !res.headers.get("content-type")?.includes("text/html")) return res;
  const url = new URL(req.url);
  const pageId = cleanId(url.pathname.match(/^\/t\/([^/]+)\/?$/)?.[1]);
  if (!pageId) return res;
  try {
    const { getDatabase } = await import("@netlify/database");
    const sql = getDatabase().sql as unknown as Sql;
    const campusId = await campusIdForPage(sql, pageId);
    const card = campusId && (await loadCard(sql, campusId));
    if (!card) return res;
    const html = injectMeta(await res.text(), metaFor(card, new URL(`/og/${card.campusId}.png`, url).href, url.href));
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    headers.set("cache-control", "public, max-age=0, must-revalidate");
    return new Response(html, { status: res.status, headers });
  } catch (e) {
    console.error("share-meta failed", pageId, e);
    return res;
  }
};

export const config: Config = { path: "/t/*", onError: "bypass" };

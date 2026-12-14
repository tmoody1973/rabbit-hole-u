import type { Config } from "@netlify/edge-functions";
import { cardKey, cardTree, cleanId, loadCard, type Card, type Sql } from "../edge-lib/card.ts";

// GET /og/<campusId>.png -> 1200x630 PNG. satori lays the card out as SVG, resvg-wasm rasterizes it.
// Fonts, wasm and the seal are static files under public/og-assets, fetched once per isolate (no runtime CDN).
// ponytail: the 50 ms edge CPU budget is the ceiling. Cold render is the heavy part, so the CDN caches the PNG
// (s-maxage) and a warm isolate keeps it in memory; if cold renders time out, pre-render PNGs at deploy instead.

const ASSETS = ["satori-layout.wasm", "resvg.wasm", "seal.png", "space-grotesk-latin-700-normal.woff", "inter-latin-400-normal.woff", "inter-latin-600-normal.woff"] as const;
let engine: Promise<{ satori: any; Resvg: any; fonts: any[]; seal: string }> | undefined;
const pngs = new Map<string, { key: string; png: Uint8Array }>();
const MAX_PNGS = 50;
const remember = (id: string, v: { key: string; png: Uint8Array }) => {
  pngs.delete(id);
  pngs.set(id, v);
  if (pngs.size > MAX_PNGS) pngs.delete(pngs.keys().next().value as string); // Map keeps insertion order: drop the oldest
};

async function boot(origin: string) {
  const [layout, resvgWasm, seal, grotesk, inter4, inter6] = await Promise.all(
    ASSETS.map(async (f) => {
      const r = await fetch(new URL(`/og-assets/${f}`, origin));
      if (!r.ok) throw new Error(`og asset ${f}: ${r.status}`);
      return r.arrayBuffer();
    }),
  );
  const [{ default: satori, init }, { initWasm, Resvg }] = await Promise.all([import("satori/standalone"), import("@resvg/resvg-wasm")]);
  await Promise.all([init(layout), initWasm(resvgWasm)]);
  let bin = "";
  for (const b of new Uint8Array(seal)) bin += String.fromCharCode(b);
  const fonts = [
    { name: "Space Grotesk", data: grotesk, weight: 700, style: "normal" },
    { name: "Inter", data: inter4, weight: 400, style: "normal" },
    { name: "Inter", data: inter6, weight: 600, style: "normal" },
  ];
  return { satori, Resvg, fonts, seal: `data:image/png;base64,${btoa(bin)}` };
}

export async function renderPng(card: Card, origin: string): Promise<Uint8Array> {
  const e = await (engine ??= boot(origin).catch((err) => { engine = undefined; throw err; }));
  const t0 = performance.now();
  const svg = await e.satori(cardTree(card, e.seal), { width: 1200, height: 630, fonts: e.fonts });
  const t1 = performance.now();
  const png = new e.Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
  console.log(`og render satori ${Math.round(t1 - t0)}ms resvg ${Math.round(performance.now() - t1)}ms`);
  return png;
}

const text = (s: string, status: number) => new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const id = cleanId(url.pathname.match(/^\/og\/([^/]+)\.png$/)?.[1]);
  if (!id || req.method !== "GET") return text("Not on file.", 404);
  try {
    const { getDatabase } = await import("@netlify/database");
    const card = await loadCard(getDatabase().sql as unknown as Sql, id);
    if (!card) return text("That campus is not on file.", 404);
    const key = cardKey(card);
    const etag = `"${key}"`;
    // Browsers and crawlers revalidate by ETag, which moves the moment the degree title does.
    const headers = {
      "content-type": "image/png",
      etag,
      // The title can change (committee rerun), so the CDN copy is short-lived and may serve stale while it refreshes.
      // A visitor's card is deleted with the campus after 7 days, so it may only linger an hour; the owner's may linger a day.
      "cache-control": card.pending ? "public, max-age=0, s-maxage=60" : `public, max-age=0, s-maxage=300, stale-while-revalidate=${id === "owner" ? 86400 : 3600}`,
    };
    if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
    let hit = pngs.get(id);
    if (hit?.key !== key) {
      hit = { key, png: await renderPng(card, url.origin) };
      remember(id, hit);
    }
    return new Response(hit.png as BodyInit, { headers });
  } catch (e) {
    console.error("og failed", id, e);
    // Link previews stay alive: a static card (the seal and the university's name) instead of an error.
    try {
      const r = await fetch(new URL("/og-assets/default-card.png", url.origin));
      if (r.ok) return new Response(await r.arrayBuffer(), { headers: { "content-type": "image/png", "cache-control": "public, max-age=0, s-maxage=60" } });
    } catch (e2) {
      console.error("og default card failed", e2);
    }
    return text("The registrar could not draw that card. Try again.", 500);
  }
};

export const config: Config = { path: "/og/*", cache: "manual", onError: "bypass" };

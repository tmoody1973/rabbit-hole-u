// Pure helpers for the share image and link preview. No Deno or Netlify imports, so vitest can run them.

export type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => PromiseLike<Record<string, any>[]>;
export interface Card { campusId: string; campusName: string; degree: string; pending: boolean }

export const OWNER_NAME = "Tarik Moody";
export const FALLBACK_DEGREE = "A Year at Rabbit Hole U";
export const FOOTER = "Rabbit Hole U · Office of the Registrar";
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export const cleanId = (s: string | null | undefined): string | null => (s && ID_RE.test(s) ? s : null);

/** Campus name and degree title for one campus, or null for an unknown/expired visitor (same rule as loadCampus). */
export async function loadCard(sql: Sql, campusId: string): Promise<Card | null> {
  let name = OWNER_NAME;
  if (campusId !== "owner") {
    const [c] = await sql`select username, status, coalesce(expires_at < now(), false) as dead from campuses where id = ${campusId}`;
    if (!c || c.status === "expired" || c.dead) return null;
    name = `@${String(c.username ?? "").slice(0, 39)}`;
  }
  const [d] = await sql`select text from prose where campus_id = ${campusId} and kind = 'degree' and ref = 'title'`;
  const degree = String(d?.text ?? "").trim();
  return { campusId, campusName: name, degree: degree || FALLBACK_DEGREE, pending: !degree };
}

export async function campusIdForPage(sql: Sql, pageId: string): Promise<string | null> {
  const [p] = await sql`select campus_id from pages where id = ${pageId}`;
  return p?.campus_id ? String(p.campus_id) : null;
}

/** Changes whenever anything drawn on the card changes: the ETag and the in-memory render cache key. */
export function cardKey(c: Card): string {
  let h = 0x811c9dc5;
  for (const ch of `v1|${c.campusName}|${c.degree}`) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

const el = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}) =>
  ({ type, props: { style, children, ...extra } });

/** The 1200x630 card as a satori element tree. */
export function cardTree(c: Card, sealSrc: string) {
  const n = c.degree.length;
  const size = n > 70 ? 48 : n > 48 ? 58 : 70;
  return el("div", { display: "flex", width: 1200, height: 630, background: "#FBF7EF", color: "#1F2A2E", fontFamily: "Inter" }, [
    el("div", { width: 18, height: 630, background: "#B9583F" }),
    el("div", { display: "flex", flexDirection: "column", flex: 1, padding: "56px 64px 44px 56px" }, [
      el("div", { display: "flex", flex: 1, alignItems: "center" }, [
        el("img", { borderRadius: 150, marginRight: 56 }, undefined, { src: sealSrc, width: 300, height: 300 }),
        el("div", { display: "flex", flexDirection: "column", flex: 1 }, [
          el("div", { fontSize: 24, fontWeight: 600, letterSpacing: 4, color: "#3F4F57", textTransform: "uppercase", marginBottom: 18 }, "Transcript"),
          el("div", { fontFamily: "Space Grotesk", fontWeight: 700, fontSize: size, lineHeight: 1.1, color: "#1F2A2E" }, c.degree),
          el("div", { width: 120, height: 6, background: "#B9583F", margin: "28px 0 24px" }),
          el("div", { fontSize: 34, fontWeight: 600, color: "#B9583F" }, c.campusName),
        ]),
      ]),
      el("div", { display: "flex", fontSize: 26, fontWeight: 400, color: "#3F4F57", borderTop: "2px solid #1F2A2E", paddingTop: 18 }, FOOTER),
    ]),
  ]);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function metaFor(c: Card, imageUrl: string, pageUrl: string) {
  return {
    title: `${c.degree} · Rabbit Hole U`,
    description: `${c.campusName}'s transcript from Rabbit Hole U, a year in review built as a small 3D campus.`,
    image: imageUrl,
    url: pageUrl,
  };
}

/** Put og/twitter tags in the head, replacing any the page already has. */
export function injectMeta(html: string, m: ReturnType<typeof metaFor>): string {
  const tags = [
    ["property", "og:type", "website"], ["property", "og:site_name", "Rabbit Hole U"],
    ["property", "og:title", m.title], ["property", "og:description", m.description],
    ["property", "og:url", m.url], ["property", "og:image", m.image],
    ["property", "og:image:width", "1200"], ["property", "og:image:height", "630"], ["property", "og:image:alt", m.title],
    ["name", "twitter:card", "summary_large_image"], ["name", "twitter:title", m.title],
    ["name", "twitter:description", m.description], ["name", "twitter:image", m.image],
    ["name", "description", m.description],
  ].map(([attr, key, val]) => `<meta ${attr}="${key}" content="${esc(val)}" />`).join("\n    ");
  const stripped = html.replace(/<meta\s+(?:property|name)=["'](?:og:[^"']*|twitter:[^"']*|description)["'][^>]*>\s*/gi, "");
  return /<\/head>/i.test(stripped) ? stripped.replace(/<\/head>/i, () => `    ${tags}\n  </head>`) : stripped;
}

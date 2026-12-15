import { describe, expect, it } from "vitest";
import { campusIdForPage, cardKey, cardTree, cleanId, injectMeta, loadCard, metaFor, type Sql } from "../netlify/edge-lib/card";

// A fake tagged-template database: answers by the first words of the query text.
const fakeSql = (tables: { campuses?: any[]; prose?: any[]; pages?: any[] }): Sql => async (strings, ...v) => {
  const q = strings.join("?");
  if (q.includes("from campuses")) return (tables.campuses ?? []).filter((r) => r.id === v[0]);
  if (q.includes("from prose")) return (tables.prose ?? []).filter((r) => r.campus_id === v[0]);
  if (q.includes("from pages")) return (tables.pages ?? []).filter((r) => r.id === v[0]);
  throw new Error(`unexpected query: ${q}`);
};
const prose = (campus_id: string, text: string) => ({ campus_id, text });

describe("loadCard", () => {
  it("reads the owner's degree title and uses the owner name", async () => {
    const c = await loadCard(fakeSql({ prose: [prose("owner", "Bachelor of Arts in Jazz and Shipping")] }), "owner");
    expect(c).toMatchObject({ campusName: "Tarik Moody", degree: "Bachelor of Arts in Jazz and Shipping", pending: false });
  });
  it("reads a visitor's own title and handle", async () => {
    const sql = fakeSql({ campuses: [{ id: "v1", username: "ada", status: "ready", dead: false }], prose: [prose("v1", "Master of Notebooks")] });
    expect(await loadCard(sql, "v1")).toMatchObject({ campusName: "@ada", degree: "Master of Notebooks" });
  });
  it("falls back, marked pending, when the degree is not written yet", async () => {
    const c = await loadCard(fakeSql({}), "owner");
    expect(c).toMatchObject({ pending: true, degree: "A Year at Rabbit Hole U" });
  });
  it("returns null for unknown, expired and dead visitors", async () => {
    expect(await loadCard(fakeSql({}), "nobody")).toBeNull();
    expect(await loadCard(fakeSql({ campuses: [{ id: "x", username: "x", status: "expired", dead: false }] }), "x")).toBeNull();
    expect(await loadCard(fakeSql({ campuses: [{ id: "y", username: "y", status: "ready", dead: true }] }), "y")).toBeNull();
  });
});

describe("page to campus and ids", () => {
  it("maps a page id to its campus", async () => {
    expect(await campusIdForPage(fakeSql({ pages: [{ id: "p1", campus_id: "owner" }] }), "p1")).toBe("owner");
    expect(await campusIdForPage(fakeSql({}), "nope")).toBeNull();
  });
  it("accepts plain ids only", () => {
    expect(cleanId("owner")).toBe("owner");
    expect(cleanId("../etc")).toBeNull();
    expect(cleanId("")).toBeNull();
    expect(cleanId("a".repeat(65))).toBeNull();
  });
});

describe("cardKey (cache invalidation)", () => {
  const base = { campusId: "owner", campusName: "Tarik Moody", degree: "A", pending: false };
  it("is stable for the same card and changes when the degree title changes", () => {
    expect(cardKey(base)).toBe(cardKey({ ...base }));
    expect(cardKey({ ...base, degree: "B" })).not.toBe(cardKey(base));
  });
});

describe("cardTree", () => {
  it("is 1200x630 on paper and carries the title, name and footer text", () => {
    const t: any = cardTree({ campusId: "owner", campusName: "Tarik Moody", degree: "Bachelor of Arts in Jazz", pending: false }, "data:image/png;base64,AA==");
    expect(t.props.style).toMatchObject({ width: 1200, height: 630, background: "#FBF7EF" });
    const s = JSON.stringify(t);
    for (const text of ["Bachelor of Arts in Jazz", "Tarik Moody", "Rabbit Hole U · Office of the Registrar", "data:image/png;base64,AA=="]) expect(s).toContain(text);
  });
});

describe("injectMeta", () => {
  const card = { campusId: "owner", campusName: "Tarik Moody", degree: 'BA in "Jazz" & <Code>', pending: false };
  const m = metaFor(card, "https://x.test/og/owner.png", "https://x.test/t/p1");
  it("puts escaped og tags in the head, with the image URL ending /og/owner.png", () => {
    const out = injectMeta("<html><head><title>R</title></head><body></body></html>", m);
    expect(out).toContain('property="og:image" content="https://x.test/og/owner.png"');
    expect(out).toContain('property="og:title" content="BA in &quot;Jazz&quot; &amp; &lt;Code&gt; · Rabbit Hole U"');
    expect(out).toContain('name="twitter:card" content="summary_large_image"');
    expect(out.indexOf("og:title")).toBeLessThan(out.indexOf("</head>"));
  });
  it("replaces tags the page already had instead of doubling them", () => {
    const html = '<head><meta property="og:title" content="old" /><meta name="description" content="old"></head>';
    const out = injectMeta(html, m);
    expect(out.match(/og:title/g)).toHaveLength(1);
    expect(out).not.toContain("old");
  });
  it("keeps $-patterns in a degree title literal instead of treating them as replacement tokens", () => {
    const evil = metaFor({ ...card, degree: "BA $' in $& x $$ y $`" }, "https://x.test/og/owner.png", "https://x.test/t/p1");
    const html = "<html><head><title>R</title></head><body>BODY</body></html>";
    const out = injectMeta(html, evil);
    expect(out).toContain("BA $' in $&amp; x $$ y $`"); // escaped, not expanded
    expect(out.match(/<\/head>/g)).toHaveLength(1);
    expect(out.match(/BODY/g)).toHaveLength(1);
  });
  it("leaves a document with no head alone", () => {
    expect(injectMeta("plain", m)).toBe("plain");
  });
});

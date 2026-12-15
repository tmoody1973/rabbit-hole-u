import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Runs against `netlify dev` (edge functions + local database). Seeds the rows it needs, so it can run on an empty local DB.
const DEGREE = "Bachelor of Arts in Jazz Radio and Shipping";
const VISITOR_DEGREE = "Master of Notebooks and Late Nights";
const PAGE = "share-e2e-page";
const VISITOR_PAGE = "share-e2e-visitor-page";

const sql = (q: string) =>
  execFileSync("npx", ["-y", "netlify-cli@27.29.0", "database", "connect", "--query", q], { encoding: "utf8", env: { ...process.env, OPENAI_API_KEY: "" } });

test.beforeAll(() => {
  // The local embedded Postgres has no pgvector, so `migrations apply` fails on the first migration. Load the schema file directly, once.
  if (!/pages/.test(sql("select to_regclass('public.pages') as t"))) sql(readFileSync("netlify/database/migrations/20261214170000_schema/migration.sql", "utf8"));
  sql(`insert into prose (id, campus_id, kind, ref, text) values ('owner:degree:title','owner','degree','title','${DEGREE}')
       on conflict (id) do update set text = excluded.text;
       insert into campuses (id, username, status, expires_at) values ('e2evisitor','e2e-ada','ready', now() + interval '1 day')
       on conflict (id) do update set status = 'ready', expires_at = excluded.expires_at;
       insert into prose (id, campus_id, kind, ref, text) values ('e2evisitor:degree:title','e2evisitor','degree','title','${VISITOR_DEGREE}')
       on conflict (id) do update set text = excluded.text;
       insert into pages (id, campus_id, kind, question, openui) values ('${PAGE}','owner','transcript','q','root = Stack([])'), ('${VISITOR_PAGE}','e2evisitor','transcript','q','root = Stack([])')
       on conflict (id) do nothing;`);
});

async function png(request: any, path: string) {
  const res = await request.get(path);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  const buf: Buffer = await res.body();
  expect([...buf.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); // PNG magic bytes
  expect([buf.readUInt32BE(16), buf.readUInt32BE(20)]).toEqual([1200, 630]); // IHDR width x height
  return res;
}

test("/og/owner.png is a 1200x630 PNG with an ETag and cache headers", async ({ request }) => {
  const res = await png(request, "/og/owner.png");
  expect(res.headers()["etag"]).toBeTruthy();
  expect(res.headers()["cache-control"]).toContain("s-maxage");
  const again = await request.get("/og/owner.png", { headers: { "if-none-match": res.headers()["etag"] } });
  expect(again.status()).toBe(304);
});

test("a visitor campus gets its own card, and unknown campuses 404", async ({ request }) => {
  const owner = await png(request, "/og/owner.png");
  const visitor = await png(request, "/og/e2evisitor.png");
  expect(visitor.headers()["etag"]).not.toBe(owner.headers()["etag"]);
  expect((await request.get("/og/nobody-here.png")).status()).toBe(404);
});

test("/t/<owner page> carries og tags with the owner's degree title and image", async ({ request }) => {
  const html = await (await request.get(`/t/${PAGE}`)).text();
  expect(html).toMatch(/property="og:image" content="[^"]*\/og\/owner\.png"/);
  expect(html).toContain(`property="og:title" content="${DEGREE}`);
  expect(html).toContain('property="og:description"');
});

test("/t/<visitor page> points at the visitor's card and title", async ({ request }) => {
  const html = await (await request.get(`/t/${VISITOR_PAGE}`)).text();
  expect(html).toMatch(/property="og:image" content="[^"]*\/og\/e2evisitor\.png"/);
  expect(html).toContain(VISITOR_DEGREE);
});

test("/t/<unknown page> serves the plain shell without og tags", async ({ request }) => {
  const res = await request.get("/t/no-such-page");
  expect(res.status()).toBe(200);
  expect(await res.text()).not.toContain("og:image");
});

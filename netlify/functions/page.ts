import type { Config } from "@netlify/functions";
import type { PageResponse } from "../../src/shared/api";
import { toReceipt } from "./ask";
import { hasControl, OWNER_NAME, type Db } from "./_lib/ctx";

export const config: Config = { path: "/api/page" };

/** PageResponse plus the campus the page belongs to (src/shared/api.ts is the client view and lags). */
export type PageBody = PageResponse & { campusId: string; campusName: string };
export type PageResult = { status: 200; body: PageBody } | { status: 404 | 500; body: { message: string } };

export async function page(id: string, { db }: { db: Db }): Promise<PageResult> {
  const { rows } = id ? await db.query("select p.id, p.kind, p.question, p.openui, p.campus_id, c.id cid, c.status, coalesce(c.expires_at < now(), false) dead, c.username from pages p left join campuses c on c.id = p.campus_id where p.id = $1", [id]) : { rows: [] };
  if (!rows[0]) return { status: 404, body: { message: "That one isn't on file." } };
  const receipts = (await db.query("select * from receipts where page_id = $1 order by id", [id])).rows.map(toReceipt);
  const r = rows[0];
  const campusId: string = r.campus_id ?? "owner";
  // A visitor page outlives nothing: a deleted, expired or dead campus takes its pages with it.
  if (campusId !== "owner" && (!r.cid || r.status === "expired" || r.dead)) return { status: 404, body: { message: "That one isn't on file." } };
  const campusName = campusId === "owner" ? OWNER_NAME : r.username;
  return { status: 200, body: { id: r.id, kind: r.kind, question: r.question, openui: r.openui, receipts, campusId, campusName } };
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET") return Response.json({ message: "GET only." }, { status: 405 });
  const raw = new URL(req.url).searchParams.get("id")?.trim().slice(0, 64) ?? "";
  const id = hasControl(raw) ? "" : raw; // NUL would make Postgres throw; an empty id is already a 404
  try {
    const { getDatabase } = await import("@netlify/database");
    const r = await page(id, { db: getDatabase().pool });
    return Response.json(r.body, { status: r.status });
  } catch (e) {
    console.error("page failed", e);
    return Response.json({ message: "The stacks could not fetch that page. Try again." }, { status: 500 });
  }
};

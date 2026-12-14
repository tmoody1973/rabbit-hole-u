import type { Config } from "@netlify/functions";
import type { PageResponse } from "../../src/shared/api";
import { toReceipt } from "./ask";
import { hasControl, type Db } from "./_lib/ctx";

export const config: Config = { path: "/api/page" };

export type PageResult = { status: 200; body: PageResponse } | { status: 404 | 500; body: { message: string } };

export async function page(id: string, { db }: { db: Db }): Promise<PageResult> {
  const { rows } = id ? await db.query("select id, kind, question, openui from pages where id = $1", [id]) : { rows: [] };
  if (!rows[0]) return { status: 404, body: { message: "That one isn't on file." } };
  const receipts = (await db.query("select * from receipts where page_id = $1 order by id", [id])).rows.map(toReceipt);
  return { status: 200, body: { id: rows[0].id, kind: rows[0].kind, question: rows[0].question, openui: rows[0].openui, receipts } };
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

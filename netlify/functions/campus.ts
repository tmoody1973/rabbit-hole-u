import type { Config } from "@netlify/functions";
import { hasControl, type Db } from "./_lib/ctx";
import { loadCampus } from "./_lib/campus-queries";

export const config: Config = { path: "/api/campus" };

export const campus = (id: string, { db }: { db: Db }): ReturnType<typeof loadCampus> => loadCampus(db, id);

/** The ready payload is a whole corpus (I4), so browsers and the CDN may reuse it briefly. Errors and the enrolling state are never cached. */
export const CACHE_CONTROL = "public, max-age=30, s-maxage=60";
export const campusResponse = (body: NonNullable<Awaited<ReturnType<typeof loadCampus>>>): Response =>
  Response.json(body, body.status === "ready" ? { headers: { "Cache-Control": CACHE_CONTROL } } : undefined);

export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET") return Response.json({ message: "GET only." }, { status: 405 });
  const raw = new URL(req.url).searchParams.get("id")?.trim().slice(0, 64) ?? "";
  const id = hasControl(raw) ? "" : raw; // NUL would make Postgres throw; an empty id is already a 404
  if (!id) return Response.json({ message: "That campus isn't on file." }, { status: 404 });
  try {
    // db.ts calls getDatabase() on import, which throws outside Netlify, so load it only when serving.
    const { getDatabase } = await import("@netlify/database");
    const body = await campus(id, { db: getDatabase().pool });
    return body ? campusResponse(body) : Response.json({ message: "That campus isn't on file." }, { status: 404 });
  } catch (e) {
    console.error("campus failed", e);
    return Response.json({ message: "The registrar could not pull that campus. Try again." }, { status: 500 });
  }
};

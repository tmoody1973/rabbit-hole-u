import type { Config } from "@netlify/functions";
import { hasControl, type Db } from "./_lib/ctx";
import { loadCampus } from "./_lib/campus-queries";

export const config: Config = { path: "/api/campus" };

export const campus = (id: string, { db }: { db: Db }): ReturnType<typeof loadCampus> => loadCampus(db, id);

export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET") return Response.json({ message: "GET only." }, { status: 405 });
  const raw = new URL(req.url).searchParams.get("id")?.trim().slice(0, 64) ?? "";
  const id = hasControl(raw) ? "" : raw; // NUL would make Postgres throw; an empty id is already a 404
  if (!id) return Response.json({ message: "That campus isn't on file." }, { status: 404 });
  try {
    // db.ts calls getDatabase() on import, which throws outside Netlify, so load it only when serving.
    const { getDatabase } = await import("@netlify/database");
    const body = await campus(id, { db: getDatabase().pool });
    return body ? Response.json(body) : Response.json({ message: "That campus isn't on file." }, { status: 404 });
  } catch (e) {
    console.error("campus failed", e);
    return Response.json({ message: "The registrar could not pull that campus. Try again." }, { status: 500 });
  }
};

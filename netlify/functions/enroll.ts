import type { Config } from "@netlify/functions";
import { enrollRequest, enrollStatus, type EnrollDeps } from "./_lib/visitor";

export const config: Config = { path: "/api/enroll" };

export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST" && req.method !== "GET") return Response.json({ message: "POST or GET only." }, { status: 405 });
  try {
    // db.ts calls getDatabase() on import, which throws outside Netlify, so load it only when serving.
    const { getDatabase } = await import("@netlify/database");
    const origin = new URL(req.url).origin;
    const deps: EnrollDeps = {
      db: getDatabase().pool,
      // A background function answers 202 at once and runs on its own for up to 15 minutes.
      start: async (campusId) => {
        const res = await fetch(`${origin}/.netlify/functions/enroll-background`, { method: "POST", body: JSON.stringify({ campusId }) });
        if (res.status !== 202) throw new Error(`enroll-background answered ${res.status}`);
      },
    };
    const r = req.method === "POST"
      ? await enrollRequest(await req.json().catch(() => null), deps)
      : await enrollStatus(new URL(req.url).searchParams.get("u") ?? "", deps);
    return Response.json(r.body, { status: r.status });
  } catch (e) {
    console.error("enroll failed", e);
    return Response.json({ message: "The registrar could not take your enrollment. Try again." }, { status: 502 });
  }
};

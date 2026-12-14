// Throwaway spike for pre-build test 4. Delete after recording results.
import { getDatabase } from "@netlify/database";

export default async () => {
  try {
    const db = getDatabase();
    const ext = await db.sql`select extname, extversion from pg_extension where extname = 'vector'`;
    const vec = await db.sql`select ('[1,0,0]'::vector <=> '[0.9,0.1,0]'::vector) as cosine_distance`;
    const fts = await db.sql`select ts_rank(to_tsvector('english', 'Shipped a podcast episode on jazz'), q) as rank,
      to_tsvector('english', 'Shipped a podcast episode on jazz') @@ q as hit
      from websearch_to_tsquery('english', 'podcasts about jazz') q`;
    const hnsw = await db.sql`select amname from pg_am where amname in ('hnsw', 'gin') order by amname`;
    return Response.json({ ok: true, ext, vec, fts, hnsw });
  } catch (e) {
    return Response.json({ ok: false, error: String(e?.message || e).slice(0, 400) }, { status: 500 });
  }
};

export const config = { path: "/api/spike/db" };

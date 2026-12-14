import { claimEnrollment, runEnrollment } from "./_lib/visitor";

// The -background suffix makes this a background function: the caller gets 202, the work runs up to 15 minutes.
// It never throws, because Netlify retries a failed background function and the pipeline must not run twice.
export default async (req: Request): Promise<void> => {
  const body = (await req.json().catch(() => null)) as { campusId?: string } | null;
  const campusId = typeof body?.campusId === "string" ? body.campusId.slice(0, 64) : "";
  if (!campusId) return;
  const { getDatabase } = await import("@netlify/database");
  const db = getDatabase().pool;
  try {
    const username = await claimEnrollment(db, campusId);
    if (username) await runEnrollment(campusId, username, { db, token: process.env.GITHUB_TOKEN });
  } catch (e) {
    console.error("enroll-background failed", e);
  }
};

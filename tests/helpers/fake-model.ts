import type { CallFn } from "../../ingest/lib/model";

/** A gateway stand-in: answers by purpose with minimal valid JSON, records receipts, and can fail a provider. */
export function fakeModel(opts: { failProvider?: string; votes?: Record<string, string> } = {}): CallFn {
  const votes = { chair: "summa cum laude", craft: "magna cum laude", curiosity: "magna cum laude", outside: "cum laude", ...opts.votes };
  return async (o, deps) => {
    if (o.provider === opts.failProvider) throw new Error(`${o.provider} is down`);
    const seat = /committee:(chair|craft|curiosity|outside)$/.exec(o.purpose)?.[1];
    const text =
      o.purpose.endsWith("tags") ? JSON.stringify({ tags: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [String(i), ["devtools"]])) })
      : o.purpose === "derive:courses" ? JSON.stringify({ courses: [{ code: "DEV 101", title: "Developer tools", tags: ["devtools"] }] })
      : o.purpose === "derive:blurbs" ? JSON.stringify({ blurbs: { "DEV 101": "Developer tools covers the repos." } })
      : o.purpose === "derive:reading-rank" ? JSON.stringify({ ids: [] })
      : seat ? JSON.stringify({ report: "The record is solid. The work is finished.", vote: votes[seat as keyof typeof votes] })
      : o.purpose.endsWith("committee:degree") ? JSON.stringify({ title: "Bachelor of Arts in Developer Tools", citation: "A year of steady shipping. Earned with honors." })
      : "Two repos shipped and a few stars kept. A plain year.";
    const receipt = { via: "Netlify AI Gateway" as const, provider: o.provider, model: o.model, tokensIn: 1, tokensOut: 1, ms: 1, costUsd: 0.001, purpose: o.purpose };
    await deps.record({ ...receipt, campusId: o.campusId });
    return { text, receipt };
  };
}

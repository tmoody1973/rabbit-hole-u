import { createRequire } from "node:module";

// Vendored sloplint (MIT, ./sloplint/LICENSE). Rules are loaded via require relative to this file
// and passed in as data, so nothing depends on the cwd.
const require = createRequire(import.meta.url);
const { analyzeText } = require("./sloplint/sloplint.cjs") as {
  analyzeText: (text: string, rules: unknown) => { score: number; findings: { id: string; match: string }[] };
};
const rules = require("./sloplint/slop-rules.json");

export const MAX_SCORE = 25;

type Gated = { text: string; score: number; path: "pass" | "rewritten" | "template" };

/** Problems the text has (empty = clean): sloplint score over the limit, or any em/en dash. */
function check(text: string): { score: number; problems: string[] } {
  const { score, findings } = analyzeText(text, rules);
  const problems = findings.map((f) => `${f.id}: "${f.match}"`);
  if (/[—–]/.test(text)) problems.push('dash: replace "—" and "–" with a comma, colon or period');
  if (score > MAX_SCORE && problems.length === 0) problems.push(`sloplint score ${score} is above ${MAX_SCORE}`);
  const failed = score > MAX_SCORE || /[—–]/.test(text);
  return { score, problems: failed ? problems : [] };
}

export async function gateProse(
  text: string,
  opts: { rewrite: (text: string, problems: string[]) => Promise<string>; template: () => string },
): Promise<Gated> {
  const first = check(text);
  if (first.problems.length === 0) return { text, score: first.score, path: "pass" };

  try {
    const rewritten = await opts.rewrite(text, first.problems);
    const second = check(rewritten);
    if (second.problems.length === 0) return { text: rewritten, score: second.score, path: "rewritten" };
  } catch {
    // ponytail: a failed rewrite falls through to the template; the caller's rewrite logs its own errors
  }
  const fallback = opts.template();
  const last = check(fallback);
  // A dirty template is a programmer bug; Q5 says no stored prose may score above the limit.
  if (last.problems.length > 0) throw new Error(`gateProse template fails the gate: ${last.problems.join("; ")}`);
  return { text: fallback, score: last.score, path: "template" };
}

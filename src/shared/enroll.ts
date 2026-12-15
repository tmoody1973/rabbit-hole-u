import type { EnrollStatus } from "./api";

// Same rule as netlify/functions/_lib/visitor.ts: 1-39 letters, digits or single hyphens, never leading or trailing.
const NAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/;

/** The username the server would accept (trimmed, lower-cased), or null. Checked before any request goes out. */
export const validUsername = (raw: string): string | null => {
  const u = raw.trim().toLowerCase();
  return NAME.test(u) ? u : null;
};

export const NAME_HELP = "A GitHub username is 1 to 39 letters, numbers or single hyphens, and can't start or end with a hyphen.";

export const STEPS: { step: Exclude<EnrollStatus["step"], "done">; label: string }[] = [
  { step: "repos", label: "Workshop stocked" },
  { step: "stars", label: "Library shelved" },
  { step: "courses", label: "Writing your course catalog" },
  { step: "transcript", label: "Issuing your transcript" },
];

export type StepState = "done" | "active" | "pending";
/** Where each step is, given the step the server reports as running (everything before it is done; "done" means all). */
export const stepStates = (current: EnrollStatus["step"]): StepState[] => {
  const at = current === "done" ? STEPS.length : STEPS.findIndex((s) => s.step === current);
  return STEPS.map((_, i) => (i < at ? "done" : i === at ? "active" : "pending"));
};

export const failureMessage = (error: EnrollStatus["error"] | undefined, username: string): string =>
  error === "unknown_user"
    ? `We couldn't find a GitHub user named ${username}. Check the spelling and try again.`
    : error === "no_2026_activity"
      ? `${username} has no public repos or stars from 2026, so there's no campus to build yet.`
      : "The registrar couldn't finish this campus. Try again.";

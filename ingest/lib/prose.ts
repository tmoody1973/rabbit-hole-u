// Every stored prose row goes through gateProse with a count-based template (Q5).
import { gateProse } from "../../netlify/functions/_lib/gate";
import { numbersOk, ROLES, type Spend } from "./model";

export interface Prose { text: string; score: number; path: "pass" | "rewritten" | "template" }

export const numsIn = (s: string): number[] => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, "")));

/** Numbers outside `allowed` mean the model invented a count: use the template. A rewrite that changes numbers is refused too. */
export async function gated(spend: Spend, text: string, allowed: number[], template: string, purpose: string): Promise<Prose> {
  const invented = !numbersOk(text, allowed);
  const g = await gateProse(invented ? template : text.trim(), {
    template: () => template,
    rewrite: async (t, problems) => {
      const r = await spend.call({
        ...ROLES.prose,
        system: "You fix flagged writing problems in one short passage. Keep every number, name and fact exactly as written. Plain words, no dashes. Reply with the passage only.",
        user: `Problems: ${problems.join("; ")}\n\nPassage: ${t}`,
        maxTokens: 400,
        purpose: `${purpose}:rewrite`,
      });
      const out = r.text.trim();
      if (!out) throw new Error("rewrite came back empty");
      if (!numbersOk(out, allowed)) throw new Error("rewrite changed the numbers");
      return out;
    },
  });
  return invented ? { ...g, path: "template" } : g;
}

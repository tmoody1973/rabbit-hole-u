// Throwaway spike for pre-build test 5. Delete after recording results.
import Anthropic from "@anthropic-ai/sdk";
import { generateSystemPrompt } from "@openuidev/lang-core";
import spec from "../openui/spec.json" with { type: "json" };

// Spike data, standing in for retrieval results.
const ITEMS = [
  { itemId: "itm_spike_gh1", text: "Starred 214 GitHub repositories in 2026; most were AI agent tooling." },
  { itemId: "itm_spike_yt1", text: "Watched 61 conference talks on YouTube, 19 of them about 3D on the web." },
  { itemId: "itm_spike_hk1", text: "Entered 5 hackathons and placed in 2." },
  { itemId: "itm_spike_bk1", text: "Read 'The Creative Act' in March and called it the book of the year." },
];

// Every FactCard/Stat must cite an itemId that came from retrieval.
function checkCitations(openui, allowed) {
  const calls = [...openui.matchAll(/\b(FactCard|Stat)\(\s*"([^"]*)"/g)];
  const bad = calls.filter(([, , id]) => !allowed.has(id)).map(([, c, id]) => `${c}:${id}`);
  return { cited: calls.map(([, , id]) => id), bad, count: calls.length };
}

export default async () => {
  const system = generateSystemPrompt({
    library: spec,
    promptOptions: { preamble: "You build one page about a person's year. Use only the retrieved items. Every Stat and FactCard cites the itemId of the item it comes from." },
  });
  const t0 = Date.now();
  try {
    const msg = await new Anthropic().messages.create({
      model: "claude-sonnet-5-5", max_tokens: 1500, system,
      messages: [{ role: "user", content: `Retrieved items:\n${JSON.stringify(ITEMS, null, 1)}\n\nQuestion: What did Tarik get up to this year?` }],
    });
    const openui = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").replace(/^```\w*\n?|```$/gm, "").trim();
    const check = checkCitations(openui, new Set(ITEMS.map((i) => i.itemId)));
    const ok = check.count > 0 && check.bad.length === 0;
    return Response.json({ ok, ms: Date.now() - t0, promptChars: system.length, check, openui, error: ok ? null : `uncited or invented itemIds: ${check.bad.join(", ") || "none cited"}` });
  } catch (e) {
    return Response.json({ ok: false, error: String(e?.message || e).slice(0, 300) }, { status: 500 });
  }
};

export const config = { path: "/api/spike/page" };

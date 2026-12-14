// Spike for test 6: the tool the voice model calls. Runs through AI Gateway and returns a receipt.
import Anthropic from "@anthropic-ai/sdk";

const ITEMS = [
  { itemId: "itm_spike_gh1", text: "Tarik starred 214 GitHub repositories in 2026, most of them AI agent tooling." },
  { itemId: "itm_spike_yt1", text: "Tarik watched 61 conference talks on YouTube in 2026, 19 of them about 3D on the web." },
  { itemId: "itm_spike_hk1", text: "Tarik entered 5 hackathons in 2026 and placed in 2." },
  { itemId: "itm_spike_bk1", text: "Tarik read The Creative Act in March 2026 and called it the book of the year." },
];

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "POST only" }, { status: 405 });
  const { question } = await req.json().catch(() => ({}));
  if (typeof question !== "string" || !question.trim() || question.length > 500)
    return Response.json({ error: "question required" }, { status: 400 });
  const t = Date.now();
  const model = "claude-sonnet-5-5";
  const m = await new Anthropic().messages.create({
    model, max_tokens: 200,
    messages: [{ role: "user", content: `Facts:\n${ITEMS.map((i) => `[${i.itemId}] ${i.text}`).join("\n")}\n\nQuestion: ${question}\nAnswer in one sentence using only these facts, then a new line "CITES:" and the itemIds used. If nothing fits, say nothing is on file.` }],
  });
  const raw = m.content[0]?.text || "";
  const [answer, cites = ""] = raw.split(/\nCITES:/);
  const itemIds = (cites.match(/itm_[a-z0-9_]+/g) || []).filter((id) => ITEMS.some((i) => i.itemId === id));
  return Response.json({
    answer: answer.trim(), itemIds,
    receipt: { via: "Netlify AI Gateway", provider: "anthropic", model, tokensIn: m.usage?.input_tokens, tokensOut: m.usage?.output_tokens, ms: Date.now() - t },
  });
};

export const config = { path: "/api/spike/ask" };

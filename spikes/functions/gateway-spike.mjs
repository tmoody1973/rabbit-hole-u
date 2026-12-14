// Throwaway spike for pre-build tests 1-3. Delete after recording results.
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

const run = async (fn) => {
  const t = Date.now();
  try { return { ok: true, ms: Date.now() - t, ...(await fn()), ms_total: Date.now() - t }; }
  catch (e) { return { ok: false, ms: Date.now() - t, error: String(e?.message || e).slice(0, 300), status: e?.status }; }
};

export default async () => {
  const gatewayEnv = {
    ANTHROPIC_BASE_URL: Boolean(process.env.ANTHROPIC_BASE_URL),
    OPENAI_BASE_URL: Boolean(process.env.OPENAI_BASE_URL),
  };
  const anthropic = new Anthropic();
  const openai = new OpenAI();

  const test1_chat = await run(async () => {
    const m = await anthropic.messages.create({
      model: "claude-sonnet-5-5", max_tokens: 30,
      messages: [{ role: "user", content: "Reply with exactly: gateway ok" }],
    });
    return { text: m.content?.[0]?.text };
  });

  const test2_stream = await run(async () => {
    const stream = anthropic.messages.stream({
      model: "claude-sonnet-5-5", max_tokens: 120,
      messages: [{ role: "user", content: "Count from 1 to 40 separated by spaces." }],
    });
    const t0 = Date.now(); const arrivals = [];
    for await (const ev of stream) if (ev.type === "content_block_delta") arrivals.push(Date.now() - t0);
    return { chunks: arrivals.length, first_ms: arrivals[0], last_ms: arrivals.at(-1) };
  });

  const test3_embed = await run(async () => {
    const r = await openai.embeddings.create({ model: "text-embedding-3-small", input: "rabbit hole" });
    return { dims: r.data?.[0]?.embedding?.length };
  });

  return Response.json({ gatewayEnv, test1_chat, test2_stream, test3_embed });
};

export const config = { path: "/api/spike/gateway" };

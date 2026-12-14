// Throwaway spike for the Thesis Committee (N6): one call per seat, four providers, all via AI Gateway.
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { OpenRouter } from "@openrouter/sdk";

const YEAR = "Shipped 12 repos, starred 214, watched 61 talks (19 on web 3D), read The Creative Act, entered 5 hackathons and placed in 2.";
const ask = (lens) => `You are ${lens} on a thesis committee reviewing this person's year: ${YEAR}\nReply in exactly two short lines: an examiner's report, then "VOTE: cum laude" or "VOTE: magna cum laude" or "VOTE: summa cum laude".`;

const seat = async (name, model, fn) => {
  const t = Date.now();
  try { const { text, usage } = await fn(); return { name, model, ok: true, ms: Date.now() - t, text: text?.trim(), usage }; }
  catch (e) { return { name, model, ok: false, ms: Date.now() - t, error: String(e?.message || e).slice(0, 240) }; }
};

export default async () => {
  const seats = await Promise.all([
    seat("chair", "claude-sonnet-5-5", async () => {
      const m = await new Anthropic().messages.create({ model: "claude-sonnet-5-5", max_tokens: 120, messages: [{ role: "user", content: ask("the committee chair") }] });
      return { text: m.content[0]?.text, usage: m.usage };
    }),
    seat("craft", "gpt-6.1-sol", async () => {
      const r = await new OpenAI().chat.completions.create({ model: "gpt-6.1-sol", messages: [{ role: "user", content: ask("the Professor of Craft, who judges what was shipped") }] });
      return { text: r.choices[0]?.message?.content, usage: r.usage };
    }),
    seat("curiosity", "gemini-3.8-flash", async () => {
      const r = await new GoogleGenAI({}).models.generateContent({ model: "gemini-3.8-flash", contents: ask("the Professor of Curiosity, who judges what was read, watched and heard") });
      return { text: r.text, usage: r.usageMetadata };
    }),
    seat("outside-sdk", "deepseek/deepseek-v4-flash", async () => {
      const r = await new OpenRouter().chat.send({ chatRequest: { model: "deepseek/deepseek-v4-flash", messages: [{ role: "user", content: ask("the outside examiner, a skeptic who finds the gap") }] } });
      return { text: r.choices?.[0]?.message?.content, usage: r.usage };
    }),
    seat("outside-openai-sdk", "deepseek/deepseek-v4-flash", async () => {
      const r = await new OpenAI().chat.completions.create({ model: "deepseek/deepseek-v4-flash", messages: [{ role: "user", content: ask("the outside examiner, a skeptic who finds the gap") }] });
      return { text: r.choices[0]?.message?.content, usage: r.usage };
    }),
  ]);
  return Response.json({ env: { gemini: !!process.env.GOOGLE_GEMINI_BASE_URL, openrouter: !!process.env.OPENROUTER_BASE_URL }, seats });
};

export const config = { path: "/api/spike/committee" };

import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { OpenRouter } from "@openrouter/sdk";
import type { Receipt } from "../../../src/shared/types";
import { costUsd } from "./pricing";

export interface CallOpts {
  provider: Receipt["provider"];
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  json?: boolean;
  purpose: string;
  campusId: string;
}

export interface GatewayClients {
  anthropic: () => Anthropic;
  openai: () => OpenAI;
  gemini: () => GoogleGenAI;
  openrouter: () => OpenRouter;
}

export interface GatewayDeps {
  record?: (r: Receipt & { campusId: string }) => Promise<void>;
  clients?: Partial<GatewayClients>;
}

// The gateway injects credentials, so every SDK is built with no arguments.
const defaultClients: GatewayClients = {
  anthropic: () => new Anthropic(),
  openai: () => new OpenAI(),
  gemini: () => new GoogleGenAI({}),
  openrouter: () => new OpenRouter(),
};

const JSON_HINT = "\n\nRespond with a single valid JSON value and nothing else.";

// db.ts calls getDatabase() on import, which throws outside Netlify, so load it only when we really write.
const defaultRecord: NonNullable<GatewayDeps["record"]> = async (r) => {
  const { sql } = await import("./db");
  await sql`insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd)
    values (${r.campusId}, ${r.purpose}, ${r.provider}, ${r.model}, ${r.tokensIn}, ${r.tokensOut}, ${r.ms}, ${r.costUsd})`;
};

interface Raw { text: string; tokensIn: number; tokensOut: number; cost?: number }

async function run(o: CallOpts, c: GatewayClients): Promise<Raw> {
  switch (o.provider) {
    case "anthropic": {
      const m = await c.anthropic().messages.create({
        model: o.model,
        max_tokens: o.maxTokens,
        system: o.json ? o.system + JSON_HINT : o.system,
        messages: [{ role: "user", content: o.user }],
      });
      const block = m.content.find((b) => b.type === "text");
      return { text: block && "text" in block ? block.text : "", tokensIn: m.usage.input_tokens, tokensOut: m.usage.output_tokens };
    }
    case "openai": {
      const r = await c.openai().chat.completions.create({
        model: o.model,
        max_completion_tokens: o.maxTokens,
        messages: [{ role: "system", content: o.system }, { role: "user", content: o.user }],
        ...(o.json ? { response_format: { type: "json_object" as const } } : {}),
      });
      return { text: r.choices[0]?.message?.content ?? "", tokensIn: r.usage?.prompt_tokens ?? 0, tokensOut: r.usage?.completion_tokens ?? 0 };
    }
    case "gemini": {
      const r = await c.gemini().models.generateContent({
        model: o.model,
        contents: o.user,
        config: {
          systemInstruction: o.system,
          maxOutputTokens: o.maxTokens,
          thinkingConfig: { thinkingBudget: 0 }, // uncapped, the pre-build test spent 682 thinking tokens
          ...(o.json ? { responseMimeType: "application/json" } : {}),
        },
      });
      const u = r.usageMetadata;
      // Thinking tokens are billed as output, so they belong in tokensOut.
      return { text: r.text ?? "", tokensIn: u?.promptTokenCount ?? 0, tokensOut: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0) };
    }
    case "openrouter": {
      const r = await c.openrouter().chat.send({
        chatRequest: {
          model: o.model,
          maxTokens: o.maxTokens,
          messages: [{ role: "system", content: o.system }, { role: "user", content: o.user }],
          ...(o.json ? { responseFormat: { type: "json_object" as const } } : {}),
        },
      });
      const content = r.choices?.[0]?.message?.content;
      return {
        text: typeof content === "string" ? content : "",
        tokensIn: r.usage?.promptTokens ?? 0,
        tokensOut: r.usage?.completionTokens ?? 0,
        cost: r.usage?.cost ?? undefined,
      };
    }
  }
}

export async function callModel(o: CallOpts, deps: GatewayDeps = {}): Promise<{ text: string; receipt: Receipt }> {
  const clients = { ...defaultClients, ...deps.clients };
  // Fail before spending tokens: OpenRouter reports its own cost, every other provider needs a listed price.
  if (o.provider !== "openrouter") costUsd(o.model, 0, 0);
  const t0 = Date.now();
  const raw = await run(o, clients);
  const ms = Date.now() - t0;
  const receipt: Receipt = {
    via: "Netlify AI Gateway",
    provider: o.provider,
    model: o.model,
    tokensIn: raw.tokensIn,
    tokensOut: raw.tokensOut,
    ms,
    costUsd: raw.cost ?? costUsd(o.model, raw.tokensIn, raw.tokensOut),
    purpose: o.purpose,
  };
  await (deps.record ?? defaultRecord)({ ...receipt, campusId: o.campusId });
  return { text: raw.text, receipt };
}

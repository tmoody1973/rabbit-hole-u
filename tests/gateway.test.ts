import { describe, expect, it, vi } from "vitest";
import { callModel, type GatewayClients } from "../netlify/functions/_lib/gateway";
import { PRICES } from "../netlify/functions/_lib/pricing";
import { freshDb } from "./helpers/pglite";

const base = { system: "sys", user: "hi", maxTokens: 100, purpose: "test", campusId: "owner" };

async function setup(clients: Partial<GatewayClients>) {
  const db = await freshDb();
  const record = async (r: any) => {
    await db.query(
      "insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [r.campusId, r.purpose, r.provider, r.model, r.tokensIn, r.tokensOut, r.ms, r.costUsd],
    );
  };
  return { db, deps: { record, clients: clients as GatewayClients } };
}

describe("callModel receipts", () => {
  it("anthropic: exact tokens, via, cost, and a receipts row", async () => {
    const create = vi.fn().mockResolvedValue({ content: [{ type: "text", text: "ok" }], usage: { input_tokens: 249, output_tokens: 34 } });
    const { db, deps } = await setup({ anthropic: () => ({ messages: { create } }) as any });
    const { text, receipt } = await callModel({ ...base, provider: "anthropic", model: "claude-sonnet-5-5" }, deps);
    expect(text).toBe("ok");
    expect(receipt.tokensIn).toBe(249);
    expect(receipt.tokensOut).toBe(34);
    expect(receipt.via).toBe("Netlify AI Gateway");
    const p = PRICES["claude-sonnet-5-5"];
    expect(receipt.costUsd).toBeCloseTo((249 * p.inPerM + 34 * p.outPerM) / 1e6, 10);
    const rows = (await db.query("select * from receipts")).rows as any[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ campus_id: "owner", purpose: "test", provider: "anthropic", tokens_in: 249, tokens_out: 34 });
  });

  it("openai: prompt/completion tokens", async () => {
    const create = vi.fn().mockResolvedValue({ choices: [{ message: { content: "yo" } }], usage: { prompt_tokens: 11, completion_tokens: 7 } });
    const { deps } = await setup({ openai: () => ({ chat: { completions: { create } } }) as any });
    const { receipt } = await callModel({ ...base, provider: "openai", model: "gpt-6.1-sol", json: true }, deps);
    expect([receipt.tokensIn, receipt.tokensOut]).toEqual([11, 7]);
    expect(create.mock.calls[0][0].response_format).toEqual({ type: "json_object" });
  });

  it("gemini: thinking budget 0, thinking tokens counted into tokensOut", async () => {
    const generateContent = vi.fn().mockResolvedValue({ text: "g", usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 5, thoughtsTokenCount: 3 } });
    const { deps } = await setup({ gemini: () => ({ models: { generateContent } }) as any });
    const { receipt } = await callModel({ ...base, provider: "gemini", model: "gemini-3.8-flash" }, deps);
    expect(generateContent.mock.calls[0][0].config.thinkingConfig.thinkingBudget).toBe(0);
    expect([receipt.tokensIn, receipt.tokensOut]).toEqual([20, 8]);
  });

  it("openrouter: uses returned usage.cost", async () => {
    const send = vi.fn().mockResolvedValue({ choices: [{ message: { content: "d" } }], usage: { promptTokens: 40, completionTokens: 9, cost: 0.000123 } });
    const { deps } = await setup({ openrouter: () => ({ chat: { send } }) as any });
    const { receipt } = await callModel({ ...base, provider: "openrouter", model: "deepseek/deepseek-v4-flash" }, deps);
    expect([receipt.tokensIn, receipt.tokensOut, receipt.costUsd]).toEqual([40, 9, 0.000123]);
  });

  it("unpriced model throws before the SDK call and writes no receipt", async () => {
    const create = vi.fn();
    const { db, deps } = await setup({ anthropic: () => ({ messages: { create } }) as any });
    await expect(callModel({ ...base, provider: "anthropic", model: "nope" }, deps)).rejects.toThrow(/price/i);
    expect(create).not.toHaveBeenCalled();
    expect((await db.query("select * from receipts")).rows).toHaveLength(0);
  });
});

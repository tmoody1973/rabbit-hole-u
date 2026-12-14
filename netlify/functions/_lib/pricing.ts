// Source: Netlify AI Gateway live catalog, https://api.netlify.com/api/v1/ai-gateway/providers/detailed,
// fetched 2026-12-14. USD per million tokens (input / output). Cached-read rates are not used:
// we bill every input token at the full rate, so receipts never understate cost.
// OpenRouter models are listed for reference only; callModel uses OpenRouter's returned usage.cost.
export const PRICES: Record<string, { inPerM: number; outPerM: number }> = {
  "claude-sonnet-5-5": { inPerM: 2, outPerM: 10 },
  // gpt-6.1-sol doubles above 272k input tokens (4 / 15); we never send prompts that large.
  "gpt-6.1-sol": { inPerM: 2, outPerM: 10 },
  "gemini-3.8-flash": { inPerM: 0.75, outPerM: 3.75 },
  "deepseek/deepseek-v4-flash": { inPerM: 0.07, outPerM: 0.14 },
};

export function costUsd(model: string, tokensIn: number, tokensOut: number): number {
  const p = PRICES[model];
  if (!p) throw new Error(`No price for model "${model}" in pricing.ts`);
  return (tokensIn * p.inPerM + tokensOut * p.outPerM) / 1e6;
}

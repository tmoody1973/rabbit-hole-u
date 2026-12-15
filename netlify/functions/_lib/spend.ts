import type { Db } from "./ctx";
import { callModel } from "./gateway";
import { makeSpend, type CallFn, type Spend } from "../../../ingest/lib/model";

/** A visitor enrollment may spend at most this much before it aborts. */
export const VISITOR_CAP_USD = 0.5;
/** Rate-limit backoff a visitor run may sleep in total (15 s, then 30 s), so E1 cannot be eaten by retries. */
export const VISITOR_MAX_SLEEP_MS = 45_000;

/**
 * The derive step's Spend (retry on rate limits, spend cap) bound to one visitor campus:
 * every call goes through the gateway and its receipt lands in the receipts table.
 */
export function campusSpend(db: Db, campusId: string, callFn: CallFn = callModel, cap = VISITOR_CAP_USD): Spend {
  const record = async (r: Parameters<Parameters<CallFn>[1]["record"]>[0]) => {
    await db.query(
      `insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [campusId, r.purpose, r.provider, r.model, r.tokensIn, r.tokensOut, r.ms, r.costUsd],
    );
  };
  // makeSpend's own receipts file is never written: its record hook is replaced by ours.
  return makeSpend("/dev/null", cap, (o) => callFn({ ...o, campusId }, { record }), undefined, VISITOR_MAX_SLEEP_MS);
}

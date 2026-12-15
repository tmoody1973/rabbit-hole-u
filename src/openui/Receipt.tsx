import type { Receipt as ReceiptT } from "../shared/types";

const fmt = (r: ReceiptT) =>
  [
    `via ${r.via}`,
    r.model,
    `${(r.tokensIn + r.tokensOut).toLocaleString("en-US")} tokens`,
    `${(r.ms / 1000).toFixed(1)} s`,
    ...(r.costUsd == null ? [] : [`$${r.costUsd.toFixed(4)}`]),
  ].join(" · ");

/** A station log slip: one line per model call. */
export function Receipt({ receipt, fromStacks = false }: { receipt: ReceiptT; fromStacks?: boolean }) {
  return (
    <div className="rounded-lg border border-dashed border-slate/50 bg-white/60 px-3 py-2 font-mono text-xs text-slate">
      <p>{fmt(receipt)}</p>
      {receipt.checkedBy && <p>{`checked by a second examiner · ${receipt.checkedBy}`}</p>}
      {fromStacks && <p>from the stacks</p>}
    </div>
  );
}

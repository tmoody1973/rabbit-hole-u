import { Renderer } from "@openuidev/react-lang";
import type { Receipt as ReceiptT } from "../shared/types";
import { library } from "./library";
import { Receipt } from "./Receipt";

/** Draws a stored or streaming OpenUI page, then the receipt slips for the calls that made it. */
export function Page({
  openui,
  receipts,
  fromStacks = false,
  isStreaming = false,
}: {
  openui: string;
  receipts: ReceiptT[];
  fromStacks?: boolean;
  isStreaming?: boolean;
}) {
  return (
    <div className="grid gap-4">
      {openui.trim() ? (
        <Renderer library={library} response={openui} isStreaming={isStreaming} />
      ) : (
        <p className="text-slate">Nothing on file for that one.</p>
      )}
      {receipts.length > 0 && (
        <div className="grid gap-2" aria-label="Receipts">
          {receipts.map((r, i) => (
            <Receipt key={i} receipt={r} fromStacks={fromStacks && i === 0} />
          ))}
        </div>
      )}
    </div>
  );
}

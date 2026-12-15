import { useState } from "react";
import { Renderer } from "@openuidev/react-lang";
import type { Receipt as ReceiptT } from "../shared/types";
import { library } from "./library";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import { Receipt } from "./Receipt";

/** Draws a stored or streaming OpenUI page, then the receipt slips for the calls that made it. */
export function Page({
  openui,
  receipts,
  fromStacks = false,
  isStreaming = false,
  id = "",
}: {
  openui: string;
  receipts: ReceiptT[];
  fromStacks?: boolean;
  isStreaming?: boolean;
  /** Identity of the page: a new page resets the error boundary; changing text while streaming does not. */
  id?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="grid gap-4">
      {openui.trim() ? (
        // Keyed by the page id and the retry count, never the text: streaming chunks must not remount the renderer.
        <ErrorBoundary
          key={`${attempt}:${id}`}
          fallback={
            <p role="alert" className="text-slate">
              This page could not be drawn.{" "}
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-semibold underline">
                Retry
              </button>
            </p>
          }
        >
          <Renderer library={library} response={openui} isStreaming={isStreaming} />
        </ErrorBoundary>
      ) : (
        <p className="text-slate">Nothing on file for that one.</p>
      )}
      {receipts.length > 0 && (
        <div className="grid gap-2" aria-label="Receipts">
          {receipts.map((r, i) => (
            <ErrorBoundary key={i} fallback={null}>
              <Receipt receipt={r} fromStacks={fromStacks && i === 0} />
            </ErrorBoundary>
          ))}
        </div>
      )}
    </div>
  );
}

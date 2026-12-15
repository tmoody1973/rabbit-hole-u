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
}: {
  openui: string;
  receipts: ReceiptT[];
  fromStacks?: boolean;
  isStreaming?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="grid gap-4">
      {openui.trim() ? (
        // Keyed by the page text, so a new page never inherits the last one's error; Retry redraws the same one.
        <ErrorBoundary
          key={`${attempt}:${openui}`}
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

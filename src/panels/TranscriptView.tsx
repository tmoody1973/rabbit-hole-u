import { Button } from "@heroui/react";
import { useState } from "react";
import { Page } from "../openui/Page";
import { getCampus, getPage, useRequest, type CampusPayload, type PageResponse } from "../shared/api";
import type { CommitteeSeat } from "../shared/types";
import { trophyStats } from "./TrophyPanel";
import { AsyncBody } from "./PanelShell";

/** The seals' file lives in public/ (the share-image edge function reads the same one). */
export const SEAL_SRC = "/og-assets/seal.png";
const OWNER_ID = "owner";
const OWNER_NAME = "Tarik Moody"; // the owner campus; a visitor campus names itself through the page response

export const SEAT_ROLE: Record<string, string> = {
  chair: "Chair",
  craft: "Professor of Craft",
  curiosity: "Professor of Curiosity",
  outside: "Outside examiner",
};
const HONORS = ["summa cum laude", "magna cum laude", "cum laude"] as const;

const honorOf = (vote: string) => {
  const v = vote.toLowerCase();
  return v.includes("summa") ? "summa cum laude" : v.includes("magna") ? "magna cum laude" : v.includes("cum laude") ? "cum laude" : null;
};

/** Votes per honor; the number shown on the transcript is always this count, never a stored one. */
export function voteTally(seats: CommitteeSeat[]): Record<(typeof HONORS)[number], number> {
  const t = { "cum laude": 0, "magna cum laude": 0, "summa cum laude": 0 };
  for (const s of seats) {
    const h = honorOf(s.vote);
    if (h) t[h]++;
  }
  return t;
}

export const tallyLine = (seats: CommitteeSeat[]) => {
  const t = voteTally(seats);
  return `Tally: ${HONORS.map((h) => `${t[h]} ${h}`).join(", ")}`;
};

/** One examiner: role, report, vote, and the gateway call that produced it (provider and model, from the payload). */
function Examiner({ seat }: { seat: CommitteeSeat }) {
  return (
    <article className="grid gap-1 rounded-xl border border-[#D9CBAA] bg-white px-4 py-3">
      <p className="text-xs font-bold tracking-wide text-green uppercase">{SEAT_ROLE[seat.seat] ?? seat.seat}</p>
      <p>{seat.report}</p>
      <p className="font-heading font-bold">Vote: {seat.vote}</p>
      <p className="rounded-lg border border-dashed border-slate/50 bg-white/60 px-3 py-2 font-mono text-xs text-slate">
        via Netlify AI Gateway · {seat.provider} · {seat.model}
        {seat.receipt && ` · ${seat.receipt.tokensIn.toLocaleString("en-US")} in, ${seat.receipt.tokensOut.toLocaleString("en-US")} out · $${seat.receipt.costUsd.toFixed(4)}`}
      </p>
    </article>
  );
}

export function CommitteeCards({ seats }: { seats: CommitteeSeat[] }) {
  if (seats.length === 0) return null;
  return (
    <section aria-label="Thesis Committee" className="grid gap-3">
      <h3 className="font-heading text-xl font-bold">Thesis Committee</h3>
      <div className="grid gap-3 sm:grid-cols-2">{seats.map((s) => <Examiner key={s.seat} seat={s} />)}</div>
      <p className="font-bold">{tallyLine(seats)}</p>
    </section>
  );
}

function Colophon({ data }: { data: CampusPayload["colophon"] }) {
  const n = (v: number, one: string, many: string) => `${v.toLocaleString("en-US")} ${v === 1 ? one : many}`;
  return (
    <section aria-label="Colophon" className="grid gap-1 rounded-xl border border-dashed border-slate/50 px-4 py-3 text-sm text-slate">
      <h3 className="font-heading text-base font-bold text-ink">Colophon</h3>
      <p>
        Building this campus cost ${data.costUsd.toFixed(2)} across {n(data.providers, "provider", "providers")} and {n(data.calls, "gateway call", "gateway calls")}.
        All of it went through Netlify AI Gateway: no API keys in this codebase.
      </p>
    </section>
  );
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <li className="grid rounded-xl border border-[#D9CBAA] bg-white px-4 py-3">
    <span className="font-heading text-3xl font-bold">{n}</span>
    <span className="text-sm text-slate">{label}</span>
  </li>
);

/** The transcript document: header, seal, totals, course rows, the generated page with its receipts, committee, colophon. */
export function TranscriptView({ page, campus, campusId }: { page: PageResponse; campus: CampusPayload; campusId: string }) {
  const name = page.campusName ?? (campusId === OWNER_ID ? OWNER_NAME : "Transcript");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const credits = campus.courses.reduce((t, c) => t + c.credits, 0);
  const wins = trophyStats(campus).wins;
  return (
    <div className="mx-auto grid max-w-4xl gap-6 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-heading text-2xl font-bold">Rabbit Hole U</span>
        <div className="flex items-center gap-3">
          {copied && <span role="status" className="text-sm text-slate">Link copied</span>}
          <Button variant="secondary" onPress={copy}>Copy link</Button>
          <a href="/" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-bold text-paper">Visit the campus</a>
        </div>
      </header>
      <div className="grid gap-6 rounded-3xl border-2 border-ink bg-[#FAF3E6] p-6 sm:p-10">
        <div className="flex items-start justify-between gap-6">
          <div className="grid gap-1">
            <p className="text-xs font-bold tracking-wide text-green uppercase">Official transcript, academic year 2026</p>
            <h1 className="font-heading text-4xl font-bold">{name}</h1>
            {campus.degree && (
              <>
                <h2 className="font-heading text-xl font-bold">{campus.degree.title}</h2>
                <p className="text-slate">{campus.degree.citation}</p>
              </>
            )}
          </div>
          <img src={SEAL_SRC} alt="Rabbit Hole U seal, class of 2026" width={112} height={112} className="size-28 shrink-0 rounded-full" />
        </div>
        <ul aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat n={campus.courses.length} label="courses" />
          <Stat n={credits} label="credits" />
          <Stat n={campus.buildings.workshop.count} label="projects shipped" />
          <Stat n={wins} label="hackathon wins" />
        </ul>
        <section aria-label="Courses" className="grid gap-1">
          <h3 className="font-heading text-xl font-bold">Courses</h3>
          <table className="w-full border-t-2 border-ink text-left text-sm">
            <thead className="text-xs tracking-wide text-slate uppercase">
              <tr><th className="py-2">Code</th><th>Course</th><th className="text-right">Credits</th></tr>
            </thead>
            <tbody>
              {campus.courses.map((c) => (
                <tr key={c.id} className="border-t border-[#D9CBAA]">
                  <td className="py-2 font-bold">{c.code}</td>
                  <td>{c.title}</td>
                  <td className="text-right font-bold">{c.credits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <Page openui={page.openui} receipts={page.receipts} />
        <CommitteeCards seats={campus.committee} />
        <Colophon data={campus.colophon} />
      </div>
    </div>
  );
}

/** A shared `/t/<pageId>` link: the transcript on its own page. The page names its campus when the server says so. */
export function SharedTranscript({ pageId }: { pageId: string }) {
  const page = useRequest(() => getPage(pageId), [pageId]);
  return (
    <main className="min-h-dvh bg-[#DDEBD9]">
      <AsyncBody state={page}>{(p) => <WithCampus page={p} />}</AsyncBody>
      {page.status === "error" && (
        <div className="mx-auto max-w-4xl px-4 pb-8">
          <a href="/" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-bold text-paper">Visit the campus</a>
        </div>
      )}
    </main>
  );
}

function WithCampus({ page }: { page: PageResponse }) {
  const campusId = page.campusId ?? OWNER_ID;
  const campus = useRequest(() => getCampus(campusId), [campusId]);
  return (
    <AsyncBody state={campus}>{(c) => <TranscriptView page={page} campus={c} campusId={campusId} />}</AsyncBody>
  );
}

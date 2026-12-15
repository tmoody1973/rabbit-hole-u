import { Button } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { ask, askTranscript, type CampusPayload } from "../shared/api";
import type { BuildingId } from "../shared/types";
import { openTranscript } from "../state/route";
import { useApp } from "../state/store";
import { PanelShell } from "./PanelShell";
import { SEAL_ALT, SEAL_WEB } from "./seal";
import { CommitteeCards } from "./TranscriptView";


/** The headline counts the real seats and providers in the payload, never a fixed "four". */
const WORDS = ["zero", "one", "two", "three", "four", "five", "six"];
const word = (n: number) => WORDS[n] ?? String(n);
export const committeeHeadline = (seats: CampusPayload["committee"]) => {
  const n = seats.length;
  const p = new Set(seats.map((s) => s.provider)).size;
  return `${word(n)[0].toUpperCase()}${word(n).slice(1)} AI models from ${word(p)} providers, via the Netlify AI Gateway, vote on the degree`;
};

/** Chip per building a course draws on, in the building's tint. */
const CHIPS: { building: BuildingId; one: string; many: string; bg: string }[] = [
  { building: "library", one: "reading", many: "readings", bg: "#D6ECEE" },
  { building: "lecture_hall", one: "lecture", many: "lectures", bg: "#E4DFF6" },
  { building: "workshop", one: "lab project", many: "lab projects", bg: "#F6DDD3" },
];

/** "20261214170000_schema" is a Netlify migration folder; the strip shows it as the database saw it. */
const GrowthStrip = ({ m }: { m: CampusPayload["migrations"] }) => (
  <section aria-label="Growth" className="grid gap-2">
    <h3 className="font-heading text-xl font-bold">How the campus grew</h3>
    <p className="text-sm text-slate">{m.count} {m.count === 1 ? "migration" : "migrations"} built this campus, applied in this order.</p>
    <ol aria-label="Migrations" className="grid gap-1">
      {m.list.map((r) => (
        <li key={r.name} className="flex items-baseline justify-between gap-3 rounded-lg border border-[#D9CBAA] bg-white px-3 py-2">
          <span className="font-mono text-xs break-all">{r.name}</span>
          <span className="shrink-0 text-sm font-bold text-green">+{r.itemsAdded.toLocaleString("en-US")} {r.itemsAdded === 1 ? "item" : "items"}</span>
        </li>
      ))}
    </ol>
  </section>
);

export function RegistrarPanel({ data, onClose }: { data: CampusPayload; onClose: () => void }) {
  const campusId = useApp((s) => s.campus.id);
  const credits = data.courses.reduce((t, c) => t + c.credits, 0);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The button asks for the stored transcript page; the box asks the station a question. Either opens as its own page. */
  const issue = async (q?: string) => {
    setBusy(true);
    setError(null);
    const r = await (q ? ask(campusId, q) : askTranscript(campusId));
    setBusy(false);
    if ("error" in r) setError(r.error);
    else openTranscript(r.data.pageId);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (question.trim() && !busy) void issue(question.trim());
  };

  return (
    <PanelShell title="Registrar" subtitle="Course catalog and transcript" tone="green" onClose={onClose}>
      <section aria-label="Degree" className="grid gap-2 rounded-2xl border-2 border-green bg-[#DDEFE4] px-5 py-4">
        <div className="flex items-center gap-3">
          <img src={SEAL_WEB} alt={SEAL_ALT} width={48} height={48} className="size-12 shrink-0 rounded-full" />
          <p className="text-xs font-bold tracking-wide text-green uppercase">Degree conferred</p>
        </div>
        {data.degree ? (
          <>
            <h3 className="font-heading text-xl font-bold">{data.degree.title}</h3>
            <p className="text-sm text-slate">{data.courses.length} courses, {credits} credits</p>
            <p className="text-sm">{data.degree.citation}</p>
          </>
        ) : (
          <p>No degree has been granted yet. The committee convenes once the campus is built.</p>
        )}
        <Button className="w-fit rounded-full" isDisabled={busy} onPress={() => void issue()}>
          {busy ? "Issuing…" : "Issue transcript"}
        </Button>
        {error && <p role="alert" className="rounded-xl border border-red/40 bg-red/10 px-3 py-2">{error}</p>}
      </section>

      <CommitteeCards seats={data.committee} headline={committeeHeadline(data.committee)} />

      <form onSubmit={submit} className="flex gap-2">
        <input
          aria-label="Request a transcript"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Request a transcript, e.g. only my shipped work"
          className="min-h-11 min-w-0 flex-1 rounded-full border-2 border-ink bg-white px-4"
        />
        <Button type="submit" isDisabled={busy || !question.trim()} className="rounded-full">Request</Button>
      </form>

      <section aria-label="Course catalog" className="grid gap-3">
        <h3 className="font-heading text-xl font-bold">Course catalog</h3>
        <p className="text-sm text-slate">Courses are found by grouping everything from every building by topic. Nobody typed these in.</p>
        {data.courses.map((c) => {
          const counts = data.coursesByBuilding?.[c.code];
          return (
            <article key={c.id} className="grid gap-1 rounded-xl border border-[#D9CBAA] bg-white px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <h4 className="font-heading font-bold"><span>{c.code}</span> <span className="font-normal">{c.title}</span></h4>
                <span className="shrink-0 text-sm font-bold text-green">{c.credits} {c.credits === 1 ? "credit" : "credits"}</span>
              </div>
              {c.blurb && <p className="text-sm text-slate">{c.blurb}</p>}
              <div className="flex flex-wrap gap-2">
                {CHIPS.map((k) => {
                  const n = counts?.[k.building] ?? 0;
                  return n > 0 ? (
                    <span key={k.building} style={{ background: k.bg }} className="rounded-full px-2.5 py-0.5 text-xs font-bold">
                      {n} {n === 1 ? k.one : k.many}
                    </span>
                  ) : null;
                })}
              </div>
            </article>
          );
        })}
      </section>

      <GrowthStrip m={data.migrations} />
    </PanelShell>
  );
}

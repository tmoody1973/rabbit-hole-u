import { Button } from "@heroui/react";
import { useState } from "react";
import { askTranscript, type CampusPayload } from "../shared/api";
import { openTranscript } from "../state/route";
import { backToOwner } from "../state/store";

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** The words every "not enrolled" surface uses (spec: those wings need the owner's accounts). */
export const NEEDS_OWNER = "Dim buildings need YouTube, Devpost and music accounts, which only the owner's campus connects.";

/**
 * What a visitor sees on their own campus: the title line, the actions, and what is lit, dim or off the air (C3).
 * `data` is absent while the campus loads or after it failed; Back to the owner is there regardless, so nobody is stranded.
 */
export function VisitorCard({ data, campusId, name }: { data?: CampusPayload; campusId: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const transcript = async () => {
    setBusy(true);
    setError(null);
    const r = await askTranscript(campusId);
    setBusy(false);
    if ("error" in r) setError(r.error);
    else openTranscript(r.data.pageId);
  };
  const row = (label: string, value: string, dim = false) => (
    <div className={`flex justify-between gap-4 ${dim ? "text-slate" : ""}`}>
      <dt className={dim ? "" : "font-bold"}>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <>
      <p className="pointer-events-none text-slate">{name} campus, Class of 2026</p>
      <div className="pointer-events-auto mt-3 flex flex-wrap gap-3" /* left column, not the mockup's top right: building panels open there and would cover them */>
        <Button variant="secondary" className="min-h-12 rounded-full" onPress={backToOwner}>Back to Tarik&apos;s campus</Button>
        {data && <Button className="min-h-12 rounded-full bg-ink text-paper" isDisabled={busy} onPress={() => void transcript()}>Your transcript</Button>}
      </div>
      {data && <section aria-label="Your campus" className="pointer-events-auto mt-4 grid max-w-sm gap-3 rounded-3xl border-2 border-ink bg-paper px-5 py-4">
        <h2 className="font-heading text-xl font-bold">You&apos;re enrolled</h2>
        <dl className="grid gap-1 text-sm">
          {row("Workshop", plural(data.buildings.workshop.count, "project", "projects"))}
          {row("Library", plural(data.buildings.library.count, "star", "stars"))}
          {row("Registrar", plural(data.courses.length, "course", "courses"))}
          {row("Radio station", "Request line open")}
          <hr className="my-1 border-[#D9CBAA]" />
          {row("Lecture hall", "Not enrolled", true)}
          {row("Trophy case", "Not enrolled", true)}
          {row("Studios and record wall", "Off the air", true)}
        </dl>
        <p className="text-xs text-slate">{NEEDS_OWNER}</p>
        {error && <p role="alert" className="text-sm font-bold text-red">{error}</p>}
      </section>}
    </>
  );
}

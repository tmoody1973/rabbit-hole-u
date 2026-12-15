import { fmtDate } from "../panels/format";
import type { Wrapped } from "../shared/types";

const n = (v: number) => v.toLocaleString("en-US");
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const H = ({ children }: { children: string }) => <h5 className="m-0 mt-2 font-heading text-base font-bold">{children}</h5>;
const day = (d: string) => fmtDate(`${d}T00:00:00Z`);

/**
 * Rhythm Lab 2026 Wrapped (S10). Every number is a field of the `wrapped` payload (computed in SQL over airplay
 * rows); the only arithmetic here is the share of new tracks. Section order follows docs/reference/rhythm-lab-2026-wrapped.html.
 */
export function WrappedCard({ wrapped: w }: { wrapped: Wrapped | undefined }) {
  if (!w || !w.shows) return <p className="text-sm text-slate"><b>Off the air.</b> No Rhythm Lab playlists on file for this campus.</p>;
  const fresh = w.tracks ? Math.round((w.newToShow / w.tracks) * 100) : 0;
  const maxMonth = Math.max(1, ...w.newByMonth);
  const lead = w.topArtists[0];
  return (
    <div className="grid gap-2 text-sm">
      <p className="m-0 text-xs font-bold tracking-wide text-slate uppercase">Rhythm Lab Radio · year in review</p>
      <p className="m-0">
        {n(w.shows)} shows aired. {n(w.tracks)} different tracks.
        {w.firstDate && w.lastDate ? ` Covers playlists dated ${day(w.firstDate)} to ${day(w.lastDate)}.` : ""}
      </p>
      <dl className="m-0 grid grid-cols-2 gap-2">
        {([["shows aired", w.shows], ["songs played", w.plays], ["different tracks", w.tracks], ["artist billings", w.artistBillings]] as const).map(([label, v]) => (
          <div key={label} className="rounded-xl bg-[#FFE2D9] px-3 py-2">
            <dt className="text-xs text-slate">{label}</dt>
            <dd className="m-0 font-heading text-xl font-bold">{n(v)}</dd>
          </div>
        ))}
      </dl>
      <H>Fresh air</H>
      <p className="m-0">{fresh}% had never been on the show: {n(w.newToShow)} tracks aired on Rhythm Lab for the first time, {n(w.returning)} came back from earlier years. Of the {n(w.newToShow)} first-timers, {n(w.newRegular)} came from regular new-music shows.</p>
      {lead && (
        <>
          <H>Most played</H>
          <p className="m-0 font-bold">{lead.artist} led the year</p>
          <ol className="m-0 grid list-none gap-0.5 p-0">
            {w.topArtists.map((a) => (
              <li key={a.artist} className="flex justify-between gap-2"><span>{a.artist}</span><span className="text-slate">{a.shows} shows · {a.plays} plays</span></li>
            ))}
          </ol>
        </>
      )}
      {w.debutCount > 0 && (
        <>
          <H>New to the Lab</H>
          <p className="m-0">{w.debutCount} artists made their debut.</p>
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {w.debuts.map((d) => <li key={d.artist} className="flex justify-between gap-2"><span>{d.artist}</span><span className="text-slate">{d.plays}</span></li>)}
          </ul>
        </>
      )}
      <H>New music by month</H>
      <ul aria-label="New music by month" className="m-0 grid list-none grid-cols-12 items-end gap-1 p-0">
        {w.newByMonth.map((v, i) => (
          <li key={MON[i]} className="grid justify-items-center gap-0.5 text-[10px] text-slate">
            <span>{v}</span>
            <span aria-hidden="true" className="w-full rounded-sm bg-teal" style={{ height: `${Math.max(2, (v / maxMonth) * 56)}px` }} />
            <span>{MON[i]}</span>
          </li>
        ))}
      </ul>
      {w.releases.length > 0 && (
        <>
          <H>Releases of the year</H>
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {w.releases.map((r) => <li key={`${r.artist}${r.release}`} className="flex justify-between gap-2"><span>{r.artist}: {r.release} <span className="text-slate">({day(r.releaseDate)})</span></span><span className="text-slate">{r.tracks} aired</span></li>)}
          </ul>
          <p className="m-0 text-xs text-slate">Only releases whose 2026 date has been confirmed are listed: {n(w.releaseCount)} so far, covering {n(w.releaseTracks)} tracks.</p>
        </>
      )}
      {w.labels.length > 0 && (
        <>
          <H>Labels of the year</H>
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {w.labels.map((l) => <li key={l.label} className="flex justify-between gap-2"><span>{l.label} <span className="text-slate">{l.artists.join(", ")}</span></span><span>{l.tracks}</span></li>)}
          </ul>
        </>
      )}
      {w.specials.length > 0 && (
        <>
          <H>The themed specials</H>
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {w.specials.map((s) => <li key={s.showId} className="flex justify-between gap-2"><span>{s.title}{s.theme ? ` · ${s.theme}` : ""} <span className="text-slate">({day(s.date)})</span></span><span className="text-slate">{s.tracks} tracks, {s.artists} artists</span></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

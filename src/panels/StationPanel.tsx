import { useEffect, useMemo, useState, type ReactNode } from "react";
import { safeUrl } from "../openui/safeUrl";
import { getCampus, type CampusPayload } from "../shared/api";
import { useApp } from "../state/store";
import type { Item } from "../shared/types";
import { Button } from "@heroui/react";
import { BoughtOnAir } from "../station/BoughtOnAir";
import { Countdown } from "../station/Countdown";
import { Crate } from "../station/Crate";
import { EpisodePlayer, ListenLink } from "../station/EpisodePlayer";
import { MixcloudEmbed } from "../station/MixcloudEmbed";
import { RecordWall } from "../station/RecordWall";
import { WrappedCard } from "../station/WrappedCard";
import { useCountdownRequest } from "../station/countdownSignal";
import { requestCountdown } from "../station/countdownSignal";
import { RequestBox } from "../station/RequestBox";
import { OnAirButton } from "../station/OnAirButton";
import { useSheet } from "./useSheet";
import { SpotifyEmbed } from "../station/SpotifyEmbed";
import { TryAsking } from "../station/TryAsking";
import { groupByShow, isSource, showDate, spotifyEpisodeId } from "../station/stationData";
import { fmtDate } from "./format";
import { PanelShell } from "./PanelShell";

const TINT = "#FFE2D9"; // Station tint: episode chips (U10)
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHOW_ROWS = 8;

type RoomId = "a" | "countdown" | "b" | "stacks" | "wall" | "log";
// Tiles, as on the Station board: Studio A (dark) and the year-end special (pink) lead, the rest follow.
const ROOMS: { id: RoomId; name: string; eyebrow: string; title: string; blurb: string; tile: string; wide?: boolean }[] = [
  { id: "a", name: "Studio A: the request line", eyebrow: "Studio A", title: "The request line", blurb: "Go on air and ask out loud", tile: "bg-ink text-paper border-ink" },
  { id: "countdown", name: "Year-end countdown", eyebrow: "Year-end special", title: "Play the countdown", blurb: "Top ten new releases of 2026, about two minutes", tile: "bg-[#FFE2D9] text-ink border-red" },
  { id: "wall", name: "The record wall", eyebrow: "The record wall", title: "Your year in music", blurb: "Top songs with 30-second previews, the Rhythm Lab crate and Wrapped", tile: "bg-white text-ink border-[#D9CBAA]", wide: true },
  { id: "b", name: "Studio B: made here", eyebrow: "Studio B: made here", title: "Shows Tarik produced", blurb: "This Bites and Rhythm Lab Radio", tile: "bg-white text-ink border-[#D9CBAA]" },
  { id: "stacks", name: "The stacks: saved episodes", eyebrow: "The stacks: saved episodes", title: "In rotation", blurb: "Podcast episodes saved this year", tile: "bg-white text-ink border-[#D9CBAA]" },
  { id: "log", name: "The program log", eyebrow: "The program log", title: "Twelve monthly segments", blurb: "What aired, month by month", tile: "bg-white text-ink border-[#D9CBAA]", wide: true },
];
const SWATCHES = ["#2F7F86", "#6B5BB5", "#E0A12B", "#2E6B4F"];

const OffAir = ({ why }: { why: string }) => (
  <p className="rounded-xl border-2 border-dashed border-slate/40 px-3 py-4 text-sm text-slate">
    <b className="font-heading text-ink">Off the air.</b> {why}
  </p>
);
const Chip = ({ children }: { children: ReactNode }) => (
  <span style={{ background: TINT }} className="rounded-full px-2.5 py-0.5 text-xs font-bold">
    {children}
  </span>
);

export function StationPanel({ data, onClose }: { data: CampusPayload; onClose: () => void }) {
  const campusId = useApp((s) => s.campus.id);
  const sheet = useSheet();
  const [openRoom, setOpenRoom] = useState<RoomId | null>("a");
  const [requests, setRequests] = useState(data.requests);
  const [pending, setPending] = useState<{ q: string; n: number } | null>(null);
  const items = data.buildings.station.items;
  // A countdown request (the Try asking starter, or the room's own button) opens its room so the player can start.
  const countdownRequest = useCountdownRequest();
  useEffect(() => {
    if (countdownRequest > 0) setOpenRoom("countdown");
  }, [countdownRequest]);
  const byId = useMemo(() => new Map(Object.values(data.buildings).flatMap((b) => b.items).map((i) => [i.id, i])), [data]);
  // N4: the lists come from the database, so re-read the campus after each answer.
  const refresh = () => {
    void getCampus(campusId).then((r) => {
      if ("data" in r && r.data.requests) setRequests(r.data.requests);
    });
  };
  const body: Record<RoomId, ReactNode> = {
    a: (
      <div className="grid gap-4">
        {sheet && <OnAirButton placement="inline" className="items-start" />}
        <TryAsking onAsk={(q) => setPending((p) => ({ q, n: (p?.n ?? 0) + 1 }))} onCountdown={requestCountdown} />
        <RequestBox onAnswered={refresh} pending={pending} />
        <RequestLists requests={requests} />
      </div>
    ),
    countdown: <CountdownRoom data={data} byId={byId} />,
    b: <StudioB items={items} />,
    stacks: <Stacks items={items.filter((i) => isSource(i, "spotify_episode"))} />,
    wall: <MusicRoom data={data} items={items} />,
    log: <ProgramLog data={data} />,
  };
  return (
    <PanelShell title="Radio station" eyebrow="WRHU" subtitle="Ask the year anything, or let it play" tone="brick" onClose={onClose}>
      <div role="group" aria-label="Station rooms" className="grid grid-cols-2 gap-3">
        {ROOMS.map((r) => {
          const on = openRoom === r.id;
          return (
            <button
              key={r.id}
              type="button"
              id={`room-${r.id}`}
              aria-expanded={on}
              aria-controls={`room-body-${r.id}`}
              onClick={() => setOpenRoom(on ? null : r.id)}
              className={`grid min-h-24 content-start gap-1 rounded-2xl border-2 px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 ${r.tile} ${r.wide ? "col-span-2" : ""} ${on ? "ring-4 ring-gold" : ""}`}
            >
              <span className="text-xs font-bold tracking-wide uppercase opacity-80">{r.eyebrow}</span>
              <span className="font-heading text-lg leading-tight font-bold">{r.title}</span>
              <span className="text-xs opacity-80">{r.blurb}</span>
              {r.id === "wall" && (
                <span aria-hidden="true" className="mt-1 flex gap-2">
                  {SWATCHES.map((c) => (
                    <span key={c} className="h-6 flex-1 rounded-md" style={{ background: c }} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {ROOMS.filter((r) => r.id === openRoom).map((r) => (
        <div key={r.id} id={`room-body-${r.id}`} role="region" aria-label={r.name} className="mt-3 rounded-2xl border border-[#D9CBAA] bg-white p-4">
          <h3 className="m-0 mb-3 font-heading text-lg font-bold">{r.name}</h3>
          {body[r.id]}
        </div>
      ))}
    </PanelShell>
  );
}

function RequestLists({ requests }: { requests: CampusPayload["requests"] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <h4 className="font-heading text-base font-bold">Top requests this week</h4>
        {requests.top.length ? (
          <ol className="m-0 grid list-none gap-1 p-0 text-sm">
            {requests.top.map((t) => (
              <li key={t.question} className="flex justify-between gap-2">
                <span>{t.question}</span>
                <span className="text-slate">×{t.n}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-slate">No requests yet this week.</p>
        )}
      </div>
      <div>
        <h4 className="font-heading text-base font-bold">Last 5 on air</h4>
        {requests.last5.length ? (
          <ul className="m-0 grid list-none gap-1 p-0 text-sm">
            {requests.last5.map((r) => (
              <li key={r.question + r.at} className="flex justify-between gap-2">
                <span>{r.question}</span>
                <span className="text-slate">{fmtDate(r.at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate">Nothing on air yet.</p>
        )}
      </div>
    </div>
  );
}

function CountdownRoom({ data, byId }: { data: CampusPayload; byId: Map<string, Item> }) {
  if (!data.countdown?.length) return <OffAir why="The countdown hasn't been written for this campus." />;
  return <Countdown countdown={data.countdown} byId={byId} />;
}

function StudioB({ items }: { items: Item[] }) {
  const eps = items.filter((i) => isSource(i, "own_podcast"));
  const mix = items.filter((i) => isSource(i, "mixcloud_episode"));
  const [all, setAll] = useState(false);
  if (!eps.length && !mix.length) return <OffAir why="Visitors can't hear Studio B: those shows need the owner's feeds." />;
  const shown = all ? eps : eps.slice(0, SHOW_ROWS);
  return (
    <div className="grid gap-3">
      <h4 className="font-heading text-base font-bold">This Bites</h4>
      {shown.map((e) => (
        <div key={e.id} className="grid gap-1">
          <div className="flex items-center gap-2 text-xs text-slate">
            <Chip>Episode</Chip>
            {fmtDate(e.happenedAt)}
          </div>
          <EpisodePlayer item={e} />
        </div>
      ))}
      {eps.length > SHOW_ROWS && (
        <button type="button" className="w-fit text-sm font-bold underline" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${eps.length} episodes`}
        </button>
      )}
      {mix.length > 0 && (
        <>
          <h4 className="font-heading text-base font-bold">Rhythm Lab Radio, on Mixcloud</h4>
          {mix.map((m) => {
            const d = showDate(m.meta.show_id);
            return (
              <div key={m.id} className="grid gap-1 rounded-2xl border-2 border-ink bg-paper p-3">
                <div className="flex items-center gap-2 text-xs text-slate">
                  <Chip>Episode</Chip>
                  {d ? `Rhythm Lab show of ${fmtDate(`${d}T00:00:00Z`)}` : fmtDate(m.happenedAt)}
                </div>
                <p className="m-0 font-heading font-bold">{m.title}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <MixcloudEmbed url={m.url} title={m.title} />
                  <ListenLink url={m.url} />
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

function Stacks({ items }: { items: Item[] }) {
  if (!items.length) return <OffAir why="Saved episodes need the owner's Spotify." />;
  const groups = groupByShow(items);
  const max = Math.max(...groups.map((g) => g.items.length));
  return (
    <div className="grid gap-4">
      <ul aria-label="Most saved shows" className="m-0 grid list-none gap-1.5 p-0">
        {groups.map((g) => (
          <li key={g.show} className="grid gap-0.5 text-sm">
            <div className="flex justify-between gap-2">
              <span className="font-bold">{g.show}</span>
              <span>{g.items.length} saved</span>
            </div>
            <div aria-hidden="true" className="h-2 rounded-full bg-ink/10">
              <div className="h-2 rounded-full bg-teal" style={{ width: `${(g.items.length / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {groups.map((g) => (
        <div key={g.show} className="grid gap-2">
          <h4 className="font-heading text-base font-bold">{g.show}</h4>
          {g.items.map((e) => <SavedEpisode key={e.id} item={e} />)}
        </div>
      ))}
    </div>
  );
}

function SavedEpisode({ item }: { item: Item }) {
  const id = spotifyEpisodeId(item);
  const link = safeUrl(item.url);
  return (
    <div className="grid gap-1.5 rounded-xl border border-[#D9CBAA] p-2.5">
      <div className="flex items-center gap-2 text-xs text-slate">
        <Chip>Episode</Chip>
        Saved {fmtDate(item.happenedAt)}
      </div>
      <p className="m-0 text-sm font-bold">{item.title}</p>
      <div className="flex flex-wrap items-center gap-2">
        {id ? <SpotifyEmbed id={id} title={item.title} /> : link && <ListenLink url={item.url} />}
      </div>
    </div>
  );
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-[#D9CBAA]">
      <h4 className="m-0">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 w-full px-3 text-left font-heading font-bold">
          {title}
        </button>
      </h4>
      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  );
}

/** The year in music: the wall, the Wrapped card, the crate and the bought-then-aired pairs. */
function MusicRoom({ data, items }: { data: CampusPayload; items: Item[] }) {
  return (
    <div className="grid gap-3">
      <RecordWall items={items} />
      <Sub title="Rhythm Lab 2026 Wrapped"><WrappedCard wrapped={data.wrapped} /></Sub>
      <Sub title="The crate: every track aired"><Crate crate={data.crate ?? []} /></Sub>
      <Sub title="Bought → on air"><BoughtOnAir pairs={data.pairs ?? []} /></Sub>
    </div>
  );
}

function ProgramLog({ data }: { data: CampusPayload }) {
  const st = data.buildings.station;
  // byMonth is cumulative (campus-queries.ts buildings()); the month's arrivals are the difference.
  const added = st.byMonth.map((n, m) => n - (m ? st.byMonth[m - 1]! : 0));
  const months = added.map((n, m) => ({ m, n })).filter((x) => x.n > 0);
  const lines = data.paLines.filter((l) => l.building === "station");
  if (!months.length && !lines.length) return <OffAir why="No segments have been logged for this campus." />;
  const latest = (m: number) => st.items.find((i) => Number(i.happenedAt.slice(5, 7)) - 1 === m && i.happenedAt.startsWith("2026"));
  return (
    <div className="grid gap-3">
      {lines.length > 0 && (
        <ul className="m-0 grid list-none gap-1 p-0 text-sm">
          {lines.map((l) => (
            <li key={l.text}>{l.text}</li>
          ))}
        </ul>
      )}
      <ol className="m-0 grid list-none gap-1.5 p-0">
        {months.map(({ m, n }) => (
          <li key={m} className="text-sm">
            <b>{MONTHS[m]}</b>: {n} {n === 1 ? "item" : "items"} on the station{latest(m) ? `, latest "${latest(m)!.title}"` : ""}
          </li>
        ))}
      </ol>
    </div>
  );
}

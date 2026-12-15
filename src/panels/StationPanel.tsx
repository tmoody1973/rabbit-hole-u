import { useEffect, useMemo, useState, type ReactNode } from "react";
import { safeUrl } from "../openui/safeUrl";
import { getCampus, type CampusPayload } from "../shared/api";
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
import { SpotifyEmbed } from "../station/SpotifyEmbed";
import { TryAsking } from "../station/TryAsking";
import { groupByShow, isSource, showDate, spotifyEpisodeId } from "../station/stationData";
import { fmtDate } from "./format";
import { PanelShell } from "./PanelShell";

const TINT = "#FFE2D9"; // Station tint: episode chips (U10)
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHOW_ROWS = 8;

type RoomId = "a" | "countdown" | "b" | "stacks" | "wall" | "log";
const ROOMS: { id: RoomId; title: string; blurb: string }[] = [
  { id: "a", title: "Studio A: the request line", blurb: "Ask the year anything" },
  { id: "countdown", title: "Countdown", blurb: "The year-end top ten" },
  { id: "b", title: "Studio B: made here", blurb: "Shows Tarik produced" },
  { id: "stacks", title: "The stacks: in rotation", blurb: "Podcast episodes saved this year" },
  { id: "wall", title: "The record wall", blurb: "The year in music, 30-second previews" },
  { id: "log", title: "The program log", blurb: "Twelve monthly segments" },
];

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
    void getCampus("owner").then((r) => {
      if ("data" in r && r.data.requests) setRequests(r.data.requests);
    });
  };
  const body: Record<RoomId, ReactNode> = {
    a: (
      <div className="grid gap-4">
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
      {ROOMS.map((r) => (
        <div key={r.id} className="rounded-2xl border border-[#D9CBAA] bg-white">
          <h3 className="m-0">
            <button
              type="button"
              id={`room-${r.id}`}
              aria-expanded={openRoom === r.id}
              onClick={() => setOpenRoom(openRoom === r.id ? null : r.id)}
              className="flex min-h-14 w-full flex-col items-start justify-center px-4 text-left"
            >
              <span className="font-heading text-lg font-bold">{r.title}</span>
              <span className="text-xs text-slate">{r.blurb}</span>
            </button>
          </h3>
          {openRoom === r.id && (
            <div role="region" aria-labelledby={`room-${r.id}`} className="px-4 pb-4">
              {body[r.id]}
            </div>
          )}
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
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 w-full px-3 text-left font-heading font-bold">
        {title}
      </button>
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

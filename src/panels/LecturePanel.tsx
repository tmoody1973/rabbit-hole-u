import { Button } from "@heroui/react";
import { useMemo, useState } from "react";
import { Page } from "../openui/Page";
import { safeUrl } from "../openui/safeUrl";
import { ask, type AskResponse, type CampusPayload } from "../shared/api";
import type { Item } from "../shared/types";
import { PlayOrWatch, parseYouTube, watchUrl } from "../station/YouTubePlayer";
import { fmtDate } from "./format";
import { PanelShell } from "./PanelShell";

/** The lecture hall is owner-only (visitors see it "not enrolled"), so the campus is always the owner's. */
const CAMPUS = "owner";
/**
 * /api/ask has no scope parameter, but its rule classifier turns the words "youtube" and "videos" into a youtube-only
 * source filter (and strips them from the search text), so the question is prefixed to scope it to lectures.
 */
export const lectureQuestion = (q: string) => `In my YouTube videos: ${q.trim()}`;

const OTHER = "Other lectures";
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export function LecturePanel({ data, onClose }: { data: CampusPayload; onClose: () => void }) {
  const videos = data.buildings.lecture_hall.items;
  const playlists = new Set(videos.map((v) => str(v.meta.playlist)).filter(Boolean)).size;
  return (
    <PanelShell title="Lecture hall" eyebrow="Douglass Hall" subtitle={`${videos.length} videos from ${playlists} YouTube playlists`} tone="violet" onClose={onClose}>
      <Search />
      <Courses videos={videos} courses={data.courses} />
    </PanelShell>
  );
}

type Answer = { status: "idle" } | { status: "loading" } | { status: "error"; error: string } | { status: "data"; data: AskResponse };

function Search() {
  const [q, setQ] = useState("");
  const [ans, setAns] = useState<Answer>({ status: "idle" });
  const run = async () => {
    if (!q.trim()) return;
    setAns({ status: "loading" });
    const r = await ask(CAMPUS, lectureQuestion(q));
    setAns("error" in r ? { status: "error", error: r.error } : { status: "data", data: r.data });
  };
  return (
    <div className="grid gap-3">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
        className="flex items-center gap-2 rounded-full border-2 border-ink bg-paper py-1.5 pr-1.5 pl-4"
      >
        <input
          type="search"
          aria-label="Search what was said"
          placeholder="Search what was said"
          value={q}
          maxLength={400}
          onChange={(e) => setQ(e.target.value)}
          className="min-h-9 flex-1 bg-transparent outline-none"
        />
        <Button type="submit" className="rounded-full bg-violet px-4 font-bold text-paper">
          Search what was said
        </Button>
      </form>
      {ans.status === "loading" && <p role="status" className="text-slate">Checking the transcripts…</p>}
      {ans.status === "error" && (
        <p role="alert" className="rounded-2xl border border-red/40 bg-red/10 px-4 py-3 text-ink">{ans.error}</p>
      )}
      {ans.status === "data" && <Page openui={ans.data.openui} receipts={ans.data.receipts} fromStacks={ans.data.fromStacks} />}
    </div>
  );
}

/** Videos grouped by the course that claims them; a video no course claimed goes to "Other lectures". */
function Courses({ videos, courses }: { videos: Item[]; courses: CampusPayload["courses"] }) {
  const groups = useMemo(() => {
    const placed = new Set<string>();
    const byId = new Map(videos.map((v) => [v.id, v]));
    const out: { key: string; title: string; list: Item[] }[] = [];
    for (const c of courses) {
      const list = c.itemIds.flatMap((id) => (byId.has(id) && !placed.has(id) ? [byId.get(id)!] : []));
      list.forEach((v) => placed.add(v.id));
      if (list.length) out.push({ key: c.id, title: `${c.code}: ${c.title}`, list });
    }
    const rest = videos.filter((v) => !placed.has(v.id));
    if (rest.length) out.push({ key: "other", title: OTHER, list: rest });
    return out;
  }, [videos, courses]);
  if (!videos.length) return <p className="text-slate">No lectures on file yet.</p>;
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} aria-label={g.title} className="grid gap-2.5">
          <h3 className="border-b border-violet/30 pb-1 font-heading text-lg font-bold">
            {g.title} <span className="text-sm font-normal text-slate">({g.list.length})</span>
          </h3>
          {g.list.map((v) => <VideoCard key={v.id} video={v} />)}
        </section>
      ))}
    </>
  );
}

function VideoCard({ video }: { video: Item }) {
  const yt = parseYouTube(video.url) ?? (str(video.meta.video_id) ? { videoId: str(video.meta.video_id)!, start: 0 } : null);
  const link = safeUrl(video.url) ?? (yt ? watchUrl(yt.videoId, 0) : undefined);
  const channel = str(video.meta.channel);
  return (
    <article className="grid gap-2 rounded-2xl border border-[#E4DFF6] bg-[#F6F3FC] p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-bold">{video.title}</h4>
        <span className="shrink-0 text-xs text-slate">{[channel, `added ${fmtDate(video.happenedAt)}`].filter(Boolean).join(", ")}</span>
      </div>
      {video.meta.has_transcript === false && <p className="text-xs text-slate">No transcript on file; searchable by title and description only.</p>}
      {yt && link && <PlayOrWatch videoId={yt.videoId} start={0} link={link} />}
    </article>
  );
}

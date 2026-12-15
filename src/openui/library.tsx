import { Chip, Button } from "@heroui/react";
import { createLibrary, defineComponent, type ComponentRenderer } from "@openuidev/react-lang";
import { useEffect } from "react";
import type { z } from "zod";
import { audio } from "../shared/audio";
import { PlayOrWatch, VIDEO_ID, parseYouTube, watchUrl } from "../station/YouTubePlayer";
import type { Source } from "../shared/types";
import { flyTo } from "../state/store";
import { safeMediaUrl, safeUrl } from "./safeUrl";
import * as spec from "./spec";

type P<C extends { props: z.ZodType }> = z.infer<C["props"]>;

const SOURCE_BADGE: Record<Source, { label: string; cls: string }> = {
  github_repo: { label: "Repo", cls: "bg-brick/15 text-brick" },
  github_star: { label: "Star", cls: "bg-teal/15 text-teal" },
  youtube: { label: "Video", cls: "bg-violet/15 text-violet" },
  devpost: { label: "Project", cls: "bg-red/15 text-red" },
  audible: { label: "Book", cls: "bg-green/15 text-green" },
  spotify_episode: { label: "Episode", cls: "bg-gold/25 text-slate" },
  spotify_track: { label: "Track", cls: "bg-gold/25 text-slate" },
  own_podcast: { label: "Podcast", cls: "bg-gold/25 text-slate" },
  apple_purchase: { label: "Purchase", cls: "bg-slate/15 text-slate" },
  rhythm_lab: { label: "Rhythm Lab", cls: "bg-violet/15 text-violet" },
  mixcloud_episode: { label: "Mix", cls: "bg-violet/15 text-violet" },
  spotify_artist: { label: "Artist", cls: "bg-gold/25 text-slate" },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function SourceBadge({ source }: { source: Source }) {
  const b = SOURCE_BADGE[source];
  if (!b) return null; // a partial or invented source never crashes the page
  return (
    <Chip size="sm" variant="soft" className={b.cls}>
      <Chip.Label>{b.label}</Chip.Label>
    </Chip>
  );
}

const Heading = ({ children }: { children: React.ReactNode }) => (
  <h3 className="font-heading text-lg font-bold text-ink">{children}</h3>
);
/** Every fact needs an itemId from retrieval; without one the component draws nothing. */
const hasId = (id: unknown): id is string => typeof id === "string" && id.trim().length > 0;
const list = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);

/** A link only when the model's URL is plain https; otherwise the text stands alone. */
const Ext = ({ href, children, label }: { href?: string; children: React.ReactNode; label?: string }) => {
  const safe = safeUrl(href);
  return safe ? (
    <a href={safe} target="_blank" rel="noreferrer" aria-label={label} className="underline decoration-ink/30 hover:decoration-ink">
      {children}
    </a>
  ) : (
    <>{children}</>
  );
};

/** Play-in-place for a lecture moment whose URL is a safe YouTube link; anything else stays text. */
const Moment = ({ yt, link }: { yt: { videoId: string; start: number } | null; link?: string }) =>
  yt && link ? <div className="mt-2"><PlayOrWatch videoId={yt.videoId} start={yt.start} link={link} /></div> : null;

/**
 * The video a LectureMoment may play: the cited item's own video (`youtube:<id>`), never the model's URL on its own.
 * The model's URL is used (for its `t=` second and link) only when it names that same video; otherwise the card shows a
 * plain link built from the item and no player.
 */
export function momentTarget(itemId: unknown, url: unknown): { yt: { videoId: string; start: number } | null; link?: string } {
  const id = typeof itemId === "string" ? itemId.replace(/^youtube:/, "") : "";
  if (!VIDEO_ID.test(id)) return { yt: null, link: safeUrl(url) ?? undefined };
  const yt = parseYouTube(url);
  const link = safeUrl(url);
  if (yt && link && yt.videoId === id) return { yt, link };
  return { yt: null, link: watchUrl(id, 0) };
}

const r = <C extends { props: z.ZodType }>(_: C, fn: ComponentRenderer<z.infer<C["props"]>>) => fn;

// Props can be partial while a page streams; every renderer tolerates missing values.
const R = {
  TranscriptPage: r(spec.TranscriptPage, ({ props, renderNode }) => (
    <section className="grid gap-4">
      <h2 className="font-heading text-2xl font-bold">{props.title}</h2>
      {props.answer && <p className="text-base leading-relaxed">{props.answer}</p>}
      {renderNode(props.blocks)}
    </section>
  )),

  ItemCard: r(spec.ItemCard, ({ props }) => !hasId(props.itemId) ? null : (
    <article data-item-id={props.itemId} className="rounded-2xl border border-gold/60 bg-white px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        {props.source && <SourceBadge source={props.source} />}
        <span className="text-xs text-slate">{props.date}</span>
      </div>
      <p className="mt-2 font-semibold">
        <Ext href={props.url}>{props.title}</Ext>
      </p>
      {props.excerpt && <p className="mt-1 text-sm text-slate">{props.excerpt}</p>}
    </article>
  )),

  StatRow: r(spec.StatRow, ({ props }) => {
    const stats = list(props.stats).filter((s) => hasId(s?.itemId));
    return stats.length === 0 ? null : (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {stats.map((s, i) => (
        <div
          key={i}
          data-item-id={s.itemId}
          className={["bg-violet/15", "bg-teal/15", "bg-brick/15", "bg-gold/25"][i % 4] + " rounded-2xl px-4 py-3"}
        >
          <div className="font-heading text-2xl font-bold">{s.value}</div>
          <div className="text-xs text-slate">{s.label}</div>
        </div>
      ))}
    </div>
    );
  }),

  Syllabus: r(spec.Syllabus, ({ props, renderNode }) => (
    <div className="grid gap-2">
      <Heading>{props.title}</Heading>
      {renderNode(props.items)}
    </div>
  )),

  LectureMoment: r(spec.LectureMoment, ({ props }) => !hasId(props.itemId) ? null : ((t) => (
    <blockquote data-item-id={props.itemId} className="rounded-2xl border border-violet/30 bg-violet/10 px-4 py-3">
      <p className="text-xs font-bold tracking-wide text-violet uppercase">The moment it clicked</p>
      <p className="mt-1 italic">{props.quote}</p>
      <p className="mt-1 text-xs text-slate">
        <Ext href={t.link}>{props.videoTitle}</Ext>
      </p>
      <Moment yt={t.yt} link={t.link} />
    </blockquote>
  ))(momentTarget(props.itemId, props.url))),

  ProjectBench: r(spec.ProjectBench, ({ props, renderNode }) => !hasId(props.itemId) ? null : (
    <div data-item-id={props.itemId} className="grid gap-2 rounded-2xl border border-teal/40 bg-teal/5 p-4">
      <Heading>{props.name}</Heading>
      <p className="text-sm text-slate">{props.blurb}</p>
      {renderNode(props.reading)}
    </div>
  )),

  TimelineStrip: r(spec.TimelineStrip, ({ props }) => {
    const entries = list(props.entries).filter((e) => hasId(e?.itemId));
    return (
    <ol className="grid grid-cols-6 gap-2 sm:grid-cols-12">
      {MONTHS.map((m, i) => {
        const here = entries.filter((e) => e.month === i + 1);
        return (
          <li key={m} className="rounded-lg bg-white px-2 py-1 text-center text-xs">
            <div className="font-semibold text-slate">{m}</div>
            {here.map((e, j) => (
              <div key={`${j}-${e.itemId}`} data-item-id={e.itemId} className="truncate text-ink" title={e.label}>
                {e.label}
              </div>
            ))}
          </li>
        );
      })}
    </ol>
    );
  }),

  TopList: r(spec.TopList, ({ props }) => {
    const entries = list(props.entries).filter((e) => hasId(e?.itemId));
    return entries.length === 0 ? null : (
    <div className="grid gap-2">
      <Heading>{props.title}</Heading>
      <ol className="grid gap-2">
        {entries.map((e, i) => (
          <li key={`${i}-${e.itemId}`} data-item-id={e.itemId} className="flex gap-3 rounded-2xl bg-white px-4 py-3">
            <span className="font-heading text-xl font-bold text-brick">{i + 1}</span>
            <span>
              <span className="font-semibold">{e.label}</span>
              <span className="block text-sm text-slate">{e.reason}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
    );
  }),

  CourseCard: r(spec.CourseCard, ({ props }) => !hasId(props.itemId) ? null : (
    <article data-item-id={props.itemId} className="rounded-2xl border border-teal/50 bg-white px-4 py-3">
      <p className="text-xs font-bold text-teal">{props.code}</p>
      <Heading>{props.title}</Heading>
      <p className="mt-1 text-sm text-slate">{props.blurb}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {list(props.counts).map((c, i) => (
          <span key={`${i}-${c.source}`} className="text-xs text-slate">
            {c.count} {SOURCE_BADGE[c.source]?.label.toLowerCase()}
          </span>
        ))}
      </div>
    </article>
  )),

  TrackPreview: r(spec.TrackPreview, ({ props }) => {
    if (!hasId(props.itemId)) return null;
    const artwork = safeMediaUrl(props.artworkUrl);
    const preview = safeMediaUrl(props.previewUrl);
    return (
    <div data-item-id={props.itemId} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3">
      {artwork && <img src={artwork} alt="" referrerPolicy="no-referrer" className="size-14 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{props.title}</p>
        <p className="truncate text-sm text-slate">{props.artist}</p>
        <p className="text-xs text-slate">
          Preview from Apple Music ·{" "}
          <Ext href={props.fullUrl} label="Full track on Apple Music">
            full track
          </Ext>
        </p>
      </div>
      {preview && (
        <Button size="sm" variant="secondary" onPress={() => audio.play(preview)}>
          Play preview
        </Button>
      )}
    </div>
    );
  }),

  FlyTo: r(spec.FlyTo, ({ props }) => <FlyToEffect building={props.building} />),
};

function FlyToEffect({ building }: { building?: P<typeof spec.FlyTo>["building"] }) {
  useEffect(() => {
    if (building) flyTo(building);
  }, [building]);
  return null;
}

export const library = createLibrary({
  id: "rhu",
  root: "TranscriptPage",
  components: spec.specComponents.map((c) =>
    defineComponent({
      name: c.name,
      description: c.description,
      props: c.props,
      component: R[c.name as keyof typeof R] as ComponentRenderer<any>,
    }),
  ),
});

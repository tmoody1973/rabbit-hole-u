// OpenUI component spec, React-free: the server builds the system prompt from it
// (`specLibrary.prompt()`), the browser binds renderers to the same names (library.tsx).
// Every component that shows a fact carries an `itemId` that must come from retrieval.
import { createLibrary, defineComponent } from "@openuidev/lang-core";
import { z } from "zod";

const SOURCES = [
  "github_repo", "github_star", "youtube", "devpost", "audible",
  "spotify_episode", "spotify_track", "own_podcast", "apple_purchase", "rhythm_lab",
  "mixcloud_episode", "spotify_artist",
] as const;
const BUILDINGS = [
  "workshop", "library", "lecture_hall", "trophy_case", "station", "registrar", "bookstore",
] as const;

const itemId = z.string().describe("Copy exactly from the retrieved items. Never invent one.");

const def = <T extends z.ZodObject>(name: string, description: string, props: T) =>
  defineComponent({ name, description, props, component: null });

export const ItemCard = def(
  "ItemCard",
  "One item: title, source badge, date, one-line excerpt, link.",
  z.object({
    itemId,
    title: z.string(),
    source: z.enum(SOURCES),
    date: z.string().describe("Human date such as 'Mar 4'"),
    excerpt: z.string().optional(),
    url: z.string().optional(),
  }),
);

export const LectureMoment = def(
  "LectureMoment",
  "A transcript excerpt with a link to the minute in the video.",
  z.object({ itemId, quote: z.string(), videoTitle: z.string(), url: z.string().optional() }),
);

export const StatRow = def(
  "StatRow",
  "Two to four numbers with labels.",
  z.object({ stats: z.array(z.object({ itemId, value: z.string(), label: z.string() })).min(2).max(4) }),
);

export const TrackPreview = def(
  "TrackPreview",
  "A song with artwork and a preview player.",
  z.object({
    itemId,
    title: z.string(),
    artist: z.string(),
    artworkUrl: z.string().optional(),
    previewUrl: z.string().optional(),
    fullUrl: z.string().describe("Link to the full track on Apple Music"),
  }),
);

export const FlyTo = def(
  "FlyTo",
  "An instruction to move the camera to a building. Shows nothing.",
  z.object({ building: z.enum(BUILDINGS) }),
);

export const CourseCard = def(
  "CourseCard",
  "Course code, title, blurb, counts by source.",
  z.object({
    itemId,
    code: z.string(),
    title: z.string(),
    blurb: z.string(),
    counts: z.array(z.object({ source: z.enum(SOURCES), count: z.number() })),
  }),
);

export const TopList = def(
  "TopList",
  "A ranked list with a reason per entry.",
  z.object({
    title: z.string(),
    entries: z.array(z.object({ itemId, label: z.string(), reason: z.string() })),
  }),
);

export const TimelineStrip = def(
  "TimelineStrip",
  "Items along the months of the year.",
  z.object({
    entries: z.array(z.object({ itemId, month: z.number().min(1).max(12), label: z.string() })),
  }),
);

export const Syllabus = def(
  "Syllabus",
  "A course or topic as an ordered reading list, in the order it was met.",
  z.object({ title: z.string(), items: z.array(z.union([ItemCard.ref, LectureMoment.ref])) }),
);

export const ProjectBench = def(
  "ProjectBench",
  "A shipped project with its reading list.",
  z.object({ itemId, name: z.string(), blurb: z.string(), reading: z.array(ItemCard.ref) }),
);

export const TranscriptPage = def(
  "TranscriptPage",
  "Root of every page: a title, an optional two-sentence answer, then blocks.",
  z.object({
    title: z.string(),
    answer: z.string().optional(),
    blocks: z.array(
      z.union([
        StatRow.ref, Syllabus.ref, ItemCard.ref, LectureMoment.ref, ProjectBench.ref,
        TimelineStrip.ref, TopList.ref, TrackPreview.ref, CourseCard.ref, FlyTo.ref,
      ]),
    ),
  }),
);

export const specComponents = [
  TranscriptPage, CourseCard, Syllabus, ItemCard, LectureMoment, ProjectBench,
  TimelineStrip, TopList, StatRow, TrackPreview, FlyTo,
];

export const specLibrary = createLibrary({ id: "rhu", root: "TranscriptPage", components: specComponents });

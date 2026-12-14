# Rabbit Hole U: design doc and PRD

Dec 12, 2026 · @Tarik Moody

## Summary

Rabbit Hole U is a year in review built as a small 3D university campus: everything Tarik shipped, read, watched and listened to in 2026 lives in six buildings, and a campus radio station answers questions about the year by voice. It is the Week 2 entry for Netlify Unwrapped (theme: work tools or year in review).

The year-in-review document is a transcript: courses taken, projects shipped, and the degree accidentally earned. Courses are not hand-written. They come from full-text search over the year's material stored in Netlify Database, with the model reranking and tagging what it finds (the gateway serves no embedding models: pre-build test 3, 2026-12-14), and every page a visitor sees is composed through Netlify AI Gateway.

| Rule from the [Unwrapped page](https://www.netlify.com/unwrapped/) | What it means here |
| --- | --- |
| Submissions close Monday, Dec 14 at 11:59pm PT (1:59am CT Tuesday) | Final production deploy happens before submitting |
| Use at least one featured primitive: AI Gateway or Netlify Database | Both are used, and both are visible in the product |
| Judged on creativity, use of the primitive, and polish | Retrieval and generation stay on Netlify; the 3D look gets a tested, single art style |
| App must be new, built on or after Dec 1, in its own project | New repo and new Netlify project |
| Live and free, no production deploys after submission until winners are announced | Voice costs are capped; nothing depends on a later deploy |
| One app per theme; solo or teams of two | Solo entry |

Prizes for the week are $1,000, $750 and $500 plus credits; the overall top three get $3,000, $1,500 and $1,000, announced Dec 18.

## Goals, non-goals and anti-goals

**Why this exists.** Every existing developer year in review covers shipped code only. The theme asks for shipped, read and learned, and the interesting story is the link between them: what you took in before each thing you built.

**Goals**

- A visitor understands the campus within ten seconds and gets their own result within one minute from a GitHub username alone.
- Tarik's campus shows a full year across eight sources, with every claim linking back to the original item.
- Netlify Database and AI Gateway do the visible work: retrieval, course catalog, reading lists, transcript, countdown script and every requested page.
- The radio station answers questions by voice and by typing, and plays a generated year-end countdown.
- One consistent toy-diorama look that holds 50 frames per second or better on a mid-range laptop.
- The transcript has its own shareable link.

**Non-goals**

- Accounts, sign-up or saved profiles for visitors.
- Live connection of visitors' YouTube, Spotify or Apple Music accounts. Those sources load only for the owner campus.
- A general-purpose assistant. The station answers questions about the year and nothing else.
- Editing or managing the underlying data from inside the app.

**Anti-goals (it fails if any of these are true, even if it works)**

- It reads as a city-builder clone or a chat box with a 3D backdrop.
- A generated page states something the data does not support.
- The look copies a commercial game's characters, buildings or interface.
- The core flow breaks without a microphone, or without an OpenAI key.
- A judge has to wait more than a few seconds with nothing on screen.

## Approaches considered

The campus was chosen because it gives each part of the theme its own place and no existing year in review uses it. Prior art was checked on Dec 12, 2026.

| Approach | What it offers | Why it lost or won |
| --- | --- | --- |
| Story slides in the Spotify Wrapped style, with a Three.js scene | Familiar, fast to read | Crowded: many GitHub versions exist, including [GitHub Wrapped](https://www.producthunt.com/posts/github-wrapped-2025), and 3D versions such as [Git City](https://github.com/srizzon/git-city). The fixed slide format also hides AI Gateway behind captions. |
| The year as a record album | Fits a radio host's voice; no prior art found | Strong for shipped work, weak for reading and video. Kept as the radio station inside the campus. |
| A voice assistant as the whole product | Impressive in a demo | A crowded genre of orb-and-voice assistants, the best-known name and look belong to a film studio, and it drops the year-in-review. Kept as the way you talk to the campus. |
| **A 3D campus with a transcript (chosen)** | A building per kind of material; courses, reading lists and a transcript come straight from the data | No campus-framed year in review was found. Buildings are functions, not items, which separates it from the 3D city projects. |

**How it will be built: decisions made**

- **Framework:** Vite with React and React Three Fiber, deployed with Netlify Functions. Vite is the lightest route and paprika3d supports React Three Fiber pages directly.
- **3D assets:** generated once with Meshy and committed as compressed GLB files, with procedural fallbacks. Nothing is generated at runtime.
- **Retrieval:** pgvector inside Netlify Database if the extension is available, with two tested fallbacks that also live in Netlify Database.
- **Generated pages:** OpenUI with a custom component library, with the model called through Netlify AI Gateway and not through OpenUI's own gateway.
- **Voice:** OpenAI's live voice model with Tarik's own key, with typed input as the default and a browser speech fallback.

## The experience

The campus is a simplified red-brick university around a central yard, with six hero buildings and a radio tower, shown as a full-bleed world that runs to a hazy horizon, ringed by dense rounded trees, with a tilt-shift blur in Orbit view so it still reads as a miniature (decision 001, 2026-12-14). You can orbit it, walk it with the mascot, or drop into first person; clicking or walking up to a building flies the camera in and opens a panel with what is inside.

### Campus layout: inspired by Howard University

The campus layout echoes Howard University's main campus, Tarik's alma mater, simplified to six hero buildings around a central yard. Building numbers are from Howard's published campus map.

| Game building | Howard counterpart | Placement |
| --- | --- | --- |
| Library | Founders Library (29) | Head of the yard, with a clock tower |
| Lecture hall | Douglass Hall (23) | Foot of the yard |
| Workshop | Mackey Building, Architecture (3) | East of the main gate |
| Radio station | WHUR Radio (49) | Northeast corner, with the tower |
| Registrar | Johnson Building, Administration (1) | Beside the main gate |
| Trophy case | Burr Gymnasium (8) with Greene Stadium (9) | Southwest, gym with the stadium oval behind it |

- **The yard** is the quad, with crossing diagonal paths.
- **The main gate** is where a visitor's camera starts.
- **The reservoir** forms the northwest edge of the scene.
- **About fifteen plain blocks** stand in for the surrounding buildings, with no interaction.
- **Streets, paths, the stadium oval and the water** are flat shapes built in code.

**Inspired by, not a copy.** The layout of a real place can be echoed. Howard's illustrated map artwork, logo, seal and clock-tower mark are the university's, so nothing is traced and no Howard branding appears. Buildings read as types ("a red-brick library with a clock tower"), not as exact replicas. The About panel says: "Campus layout inspired by Howard University, my alma mater. Not affiliated with or endorsed by the university."

### Three ways to explore

| Mode | Controls | Notes |
| --- | --- | --- |
| Orbit (default) | Drag to rotate, scroll or pinch to zoom, right-drag or two fingers to pan | Keeps the whole campus readable in the first ten seconds |
| Walk with Tabs | WASD or arrow keys, or an on-screen stick on phones; the camera follows behind Tabs | Walking up to a door opens that building. The main walking mode. |
| First person | WASD plus mouse look on desktop; stick plus drag on phones | A toggle from the view switcher; Escape returns to orbit |

Walking uses simple box collision against buildings and keeps the player on the ground plane. Orbit view limits tilt and zoom so the camera never goes under the ground or loses the campus.

### The six buildings

| Building | Holds | Inside |
| --- | --- | --- |
| Workshop | GitHub repos shipped in 2026 | A bench per project: what it is, when it shipped, and its reading list (the stars, videos and episodes that came before it) |
| Library | GitHub stars; Audible audiobooks in a second wing | Shelves by topic. Stars are code worth keeping, audiobooks are what Tarik actually read. (Product Hunt upvotes dropped 2026-12-14: pre-build test 9, no API token obtainable.) |
| Lecture hall | YouTube playlists with transcripts | A lecture per video, searchable by what was said, with links to the exact minute |
| Trophy case (in the quad) | Devpost entries and own launches | Every hackathon entry, with wins lit |
| Radio station | Podcasts, music, and the voice | The request line, the countdown, own shows, saved episodes, the year's music |
| Registrar | The transcript | Course catalog, credits, and the degree earned. Issues the shareable page. |

### What the data becomes

- **Courses.** Items from every source are clustered by topic. Each cluster becomes a course with a name and number, such as "MCP 301: 14 readings, 6 lectures, 2 lab projects."
- **Reading lists.** For each shipped project, the nearest items dated before it. This is the link between input and output.
- **Transcript.** Courses, projects, hackathon record, shows produced, and a degree title written from the mix of courses.
- **Requested pages.** Any question produces a page in the same visual language: a syllabus, a timeline, a top-five, a comparison.

### Visitor flow (judges)

1. Land on the campus with Tarik's year loaded and a one-line explanation. The tower is lit and a prompt reads "Enroll with your GitHub username."
2. Enter a username. Within a minute the workshop and library fill with their repos and stars, courses are generated, and the registrar issues their transcript.
3. Lecture hall, trophy case and studios show as "not enrolled" for visitors, with a note that those wings need the owner's accounts.
4. They can ask the request line questions about their own year by typing or by voice.
5. The transcript link is theirs to share.

### Owner flow (Tarik's campus)

1. All six buildings are full. The countdown plays from the station on request.
2. A guided tour button flies the camera building to building in about ninety seconds for anyone who wants the short version.
3. Every item links out: repo, video at its timestamp, Devpost page, episode, product page.

## The radio station

The station is the one building that speaks: it is where you ask the campus questions and where the year is broadcast back. Its tower is visible from everywhere and lights up whenever the station is talking, so you can call in from any building.

| Room | What it does | Content |
| --- | --- | --- |
| Studio A: the request line | Answers a spoken or typed question. The page draws on screen, the voice reads a one-line summary, and the camera flies to the building the answer came from. | Everything in the database |
| The countdown | A two-minute year-end special: the top ten of 2026 counted down across all sources. A music preview plays under each entry. | Script written by AI Gateway from stored data; read by the voice |
| Studio B: made here | Shows Tarik produced. Episodes play in full in a built-in player from the shows' public feeds. These also appear on the transcript as shipped work. | This Bites and Rhythm Lab Radio, from their public feeds |
| The stacks: in rotation | Podcast episodes saved during the year, grouped by show, with a chart of most-saved shows | Spotify saved episodes |
| The record wall | The year in music: top songs, albums and artists, each with a 30-second preview | Apple Music Replay summary through MusicKit |
| The program log | Twelve monthly segments: what was coming in that month and what came out of it | Generated from stored data |

### Limits that shape the content

- **Music plays as previews through Apple only.** Spotify removed preview links for apps created after November 2024 ([Spotify's announcement](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api)). Apple's MusicKit plays catalog previews with a developer token, and its API returns the latest Replay summary ([MusicKit](https://developer.apple.com/musickit)).
- **Replay needs one sign-in.** Tarik authorizes once during ingest; the top songs, albums and artists are stored, so visitors never sign in to Apple.
- **Podcast text is titles and show notes.** Spotify does not provide episode transcripts. Loading transcripts or scripts for Tarik's own shows would make Studio B searchable by what was said.
- **The rotation chart counts saved episodes, not hours listened.** The interface says "saved", never "played".
- **Previews carry Apple Music attribution and a link to the full track**, as Apple's usage terms expect.

### For visitors

Visitors get Studio A and a countdown built from their stars and repos, without music. Studio B, the stacks and the record wall are labeled off the air.

## The campus bookstore

The bookstore is a seventh, small building beside the main gate that shows Rabbit Hole U merch, lets a visitor dress Tabs in it, and links out to a real store. The six content buildings hold the year; the bookstore holds no year data and makes no model or database calls.

| Part | How it works |
| --- | --- |
| Merch shelf | Panel with seven items: crewneck, hoodie, tee, cap, tote, mug, sticker. Each shows a product photo, a name and a price. |
| Try it on Tabs | A button on each wearable item. Tabs changes outfit and keeps it on while walking the campus, in all three view modes. |
| Buy | Opens the item's page on a Printful Quick Store in a new tab. Checkout, payment, printing and shipping all happen there. |

### How Tabs wears it

- The seal and the other chest designs are transparent PNGs applied to the sweater as a decal in code. No new Meshy model is needed for a new design.
- Sweatshirt colors (teal, brick, cream, ink) are a material color change.
- The cap and the tote are two small Meshy props attached to Tabs's head and hand.

### The real store

Printful Quick Stores is a free storefront hosted by Printful: products are designed in the Printful dashboard, shoppers pay there, and Printful prints and ships ([Quick Stores](https://www.printful.com/quick-store)). It is available only to sellers and shoppers in the US and cannot use a custom domain ([comparison](https://help.printful.com/hc/en-us/articles/15045161765916-How-is-Quick-Stores-different-from-ecommerce-platform-integrations)). Product photos for the shelf are the mockup images downloaded from the Printful dashboard and committed to the repo, so the app never calls the Printful API.

The app stays free to use: nothing is sold inside it, and the Buy button is an outbound link. A visitor outside the US sees "Ships within the US" on the Buy button.

### Merch designs

Five designs, each generated as a flat graphic on a transparent background and then placed on products in Printful.

| # | Design | Goes on |
| --- | --- | --- |
| 1 | The seal | Sticker, mug, Tabs's sweater patch |
| 2 | Varsity crewneck: arched "RABBIT HOLE", the seal, "UNIVERSITY" | Crewneck, hoodie |
| 3 | Athletics mark: Tabs's head with a "TABS" wordmark | Tee, cap |
| 4 | WRHU campus radio | Tee, tote |
| 5 | Department of One More Tab | Tee |

Rules for every design: original artwork only, no real university's name, seal, mascot or lettering; four colors or fewer from the campus palette; exact spelling checked before upload.

Before anything is sold: check that "Rabbit Hole University" and "Tabs" are free to use, and export each design at the print size Printful asks for on that product.

## Data sources and ingest

Eight sources feed the owner campus; two of them (GitHub repos and stars) are public and also work live for any visitor. Everything else is imported once by local scripts and stored in Netlify Database, so the deployed site never calls those services.

| Source | How it is read | What is stored | Runs where | Known limit |
| --- | --- | --- | --- | --- |
| GitHub repos | REST API, public | Name, description, README, topics, created and pushed dates | Netlify Function (live) and local | Private repos need a token; owner import uses one |
| GitHub stars | REST API with the star media type, which returns the date starred | Repo, description, topics, starred date | Netlify Function (live) and local | Unauthenticated calls are rate limited; the function uses a server token |
| YouTube playlists | YouTube Data API v3 with an API key | Video title, channel, description, date added | Local script | Public or unlisted playlists only; Watch Later and history are not exposed |
| YouTube transcripts | An unofficial transcript library | Full transcript in timestamped passages | Local script only | YouTube blocks most cloud IP addresses ([library notice](https://pypi.org/project/youtube_transcript_api)); some videos have no transcript and fall back to title and description |
| Devpost entries | One scrape of the public portfolio page and each project page | Project name, hackathon, write-up, built-with tags, win or not, date | Local script | No official API; win status and dates are checked by hand against about 30 entries |
| Audible library (added 2026-12-14) | audible-cli 0.3.2 (unofficial; Tarik logs in once on his own Mac, credentials stay in ~/.audible) | Title, authors, narrators, runtime, category ladders, date added, Plus Catalog flag, cover image, Audible link | Local script | Owner only, never run for visitors or on Netlify. Raw export stays in `ingest/out/` (gitignored); only the listed fields are stored. Gray area under Audible's terms even for personal use |
| Apple purchases, work account (added 2026-12-14) | Apple's purchase history page (reportaproblem.apple.com), read once in Tarik's signed-in browser | Song, artist, purchase date | Local, one-time | No API; 939 songs in 2026. Prices, order numbers and the account stay out of the database. Subscriptions excluded |
| Rhythm Lab Radio airplay (added 2026-12-14) | Full 2026 show playlists supplied by Tarik (`rhythm_lab_2026_playlists.json` / `.csv`, plus `stats.json`) | Show id, date, title, theme, themed-special flag, hour, position, artist, title, featuring, track id, new-to-show flag, first-ever play, all-time plays, release status, release, label, release date | Local script | 39 shows, 1,101 plays, 1,034 distinct track ids (Wrapped page says 1,038; `stats.json` predates the Dec 4 show: 38 / 1,069). Per-show `drive_url` Google Docs are private (401 signed out) and are never shown. |
| Spotify saved episodes and shows | Web API with a one-time login | Episode title, show, description, date saved | Local script | Development mode needs Premium and allows five users; no podcast listening history |
| Own podcast feeds | Public RSS | Episode title, description, date, link | Local script | Text is show notes unless transcripts are supplied |
| Apple Music Replay | Apple Music API with a developer token and one user sign-in | Top songs, albums, artists; catalog IDs and preview links | Local script | Returns the latest eligible Replay year |

### Ingest rules

- Every stored item keeps its source, its original link and its date. A page may only state what an item supports.
- Only items dated in 2026 are loaded, except a project's reading list may reach back to late 2025.
- Long text (transcripts, READMEs, Devpost write-ups) is split into passages of about 300 words with a 40-word overlap; each passage keeps its timestamp or position.
- Ingest scripts are safe to run twice: each item has a stable key from source and ID, and a second run updates in place.
- Tokens and keys live in a local environment file and in Netlify environment variables, never in the repository.
- Displayed excerpts from transcripts are one or two lines, always with a link to the video.

### Visitor enrollment (live path)

1. A function fetches the user's public repos and starred repos for 2026.
2. Items are embedded and written under a visitor ID that expires after seven days.
3. Courses, reading lists and the transcript are generated from those rows.
4. A username already enrolled within the last day is served from the stored result.

## Retrieval on Netlify Database

All retrieval runs inside Netlify Database, which is managed Postgres queried from functions with the `@netlify/database` package ([API reference](https://docs.netlify.com/build/data-and-storage/netlify-database/api/)). Schema changes are migration files under `netlify/database/migrations/`, applied on deploy.

### Tables

```sql
-- one row per thing: a repo, a star, a video, an entry, an episode, a song
create table items (
  id          text primary key,        -- source + source id
  campus_id   text not null,           -- 'owner' or a visitor id
  source      text not null,           -- github_repo, github_star, youtube, devpost,
                                       -- spotify_episode, own_podcast, apple_music
  building    text not null,           -- workshop, library, lecture_hall, trophy_case, station
  title       text not null,
  summary     text,
  url         text not null,
  happened_at timestamptz not null,
  meta        jsonb default '{}'       -- win flag, show name, preview url, topics
);

-- searchable text, one or many per item
create table passages (
  id        bigserial primary key,
  item_id   text references items(id) on delete cascade,
  campus_id text not null,
  position  int not null,              -- order, or seconds into a video
  body      text not null,
  topics    text[],                     -- model-assigned topic tags (no embeddings: test 3)
  tsv       tsvector generated always as (to_tsvector('english', body)) stored
);

create table courses (
  id text primary key, campus_id text, code text, title text,
  blurb text, item_ids text[], credits int
);

create table reading_lists (
  project_item_id text, source_item_id text, campus_id text,
  score real, primary key (project_item_id, source_item_id)
);

-- every generated page, so links are permanent and repeat questions are free
create table pages (
  id text primary key, campus_id text, kind text,   -- transcript, syllabus, request, countdown
  question text, openui text not null, cited_item_ids text[],
  created_at timestamptz default now()
);
```

Indexes: a GIN index on `passages.tsv` for full-text search, a GIN index on `passages.topics`, and ordinary indexes on `campus_id` and `happened_at`.

### How a question is answered

1. A fast model classifies the question: sources, dates and topic tags.
2. Full-text search over `passages` for that campus (`websearch_to_tsquery`), top 40 by rank, widened by matching topic tags, with date and source filters when the question names them ("in March", "videos about"). The model then reranks the 40 and keeps the best 12. (Fallback chosen after pre-build test 3 failed.)
3. The top 12 passages, with their parent items, go to the model.
4. The model returns a page in OpenUI's language plus the list of item IDs it cited. Uncited claims are rejected by a check that every card on the page maps to a retrieved item.
5. The page is stored in `pages` and returned.

### Courses and reading lists (computed once per campus)

- **Courses:** the model tags every item with topics in batches through the gateway, then groups the tags into 6 to 12 courses, names each one and assigns a course code. (Embeddings are not available through the gateway: pre-build test 3.) Clusters smaller than four items merge into an "Independent study" course.
- **Reading lists:** for each shipped project, items from other sources dated up to 120 days before it shipped that share its topic tags or match its description in full-text search; the model ranks them and keeps up to 8.
- **Credits:** one credit per four items, capped at five per course, so the transcript reads like a real one.

### Two things to confirm, with fallbacks

| Question | Why it is open | If it fails |
| --- | --- | --- |
| Does `create extension vector` work? | Netlify's database docs never mention extensions. Netlify's own skills repo describes the database as Neon-backed ([repo](https://github.com/netlify/context-and-tools)), and Neon supports pgvector, so it probably does. | Store embeddings as `real[]` and compute cosine similarity in the function. At a few thousand passages this takes milliseconds. |
| Does AI Gateway proxy embedding requests? | The [AI Gateway page](https://docs.netlify.com/build/ai-gateway/overview/) lists chat and image models and does not mention embeddings. | Full-text search only for recall, then the model reranks the top 40. Course clustering uses model-assigned topic tags instead of vectors. |

Either fallback keeps all retrieval inside Netlify Database.

### Free plan limits that matter

The free plan allows 5 GB of storage and 48 compute units per database per billing period ([limits](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/)). The owner corpus is a few thousand passages, well under the storage limit. Sleep on inactivity stays on to protect compute units.

## AI Gateway and the generated pages

Every piece of generated text and every generated page goes through Netlify AI Gateway. Netlify injects provider keys and base URLs into functions, so the official SDKs work with no configuration ([AI Gateway overview](https://docs.netlify.com/build/ai-gateway/overview/)).

### What AI Gateway does here

| Job | When | Model (from the gateway's list) |
| --- | --- | --- |
| Name and describe courses from clusters | Once per campus | `claude-sonnet-5-5` |
| Write the transcript and degree title | Once per campus | `claude-sonnet-5-5` |
| Compose a requested page from retrieved passages | Every question | `claude-sonnet-5-5` |
| Write the countdown script and monthly program log | Once per campus | `claude-sonnet-5-5` |
| Classify a question (which sources, which dates) before search | Every question | `gemini-3.8-flash` |
| Tag every item with topics (replaces embeddings, which the gateway does not serve) | Ingest | `gemini-3.8-flash` |
| Rerank the top 40 search results to the best 12 | Every question | `gemini-3.8-flash` |
| Diploma seal and course crest images | Once per campus | `gpt-image-2` |
| Thesis Committee: four examiner reports and votes, then the chair's degree (N6) | Once per campus | `claude-sonnet-5-5` (chair), a GPT model, a Gemini model, an OpenRouter-served model |
| Second examiner: check each page's facts against their items (N7) | Every generated page | A cheap model from a different provider than the page's author, e.g. `gemini-3.8-flash` |

### Gateway limits to design around

- **Rate limit on the free plan is 90 credits per minute across the team**, and $1 of usage is 180 credits. Visitor enrollment is queued, and results are stored so a repeat visit costs nothing.
- **Context is capped at 200,000 tokens.** Requests carry at most 12 passages, far under the cap.
- **The gateway activates only after the first production deploy.** An empty first deploy happens before any AI code is tested.
- **Streaming is not mentioned in the gateway docs.** Pages are built to appear whole if the stream does not arrive in pieces.

### Generated pages with OpenUI

OpenUI lets the model answer with interface components from a library you define, written in a compact language that a renderer draws ([OpenUI docs](https://www.openui.com/docs)). Components are declared with `defineComponent` and grouped with `createLibrary` from `@openuidev/react-lang`, with props as Zod schemas, and `library.prompt()` produces the system prompt ([defining components](https://www.openui.com/docs/openui-lang/defining-components)).

The model is called from a Netlify Function through AI Gateway, not through OpenUI's hosted gateway, so OpenUI is only the page format and renderer.

**The component library (the model may use only these)**

| Component | Shows |
| --- | --- |
| `TranscriptPage` | The full transcript: header, course rows, credits, degree |
| `CourseCard` | Course code, title, blurb, counts by source |
| `Syllabus` | A course or topic as an ordered reading list |
| `ItemCard` | One item: title, source badge, date, one-line excerpt, link |
| `LectureMoment` | A transcript excerpt with a link to the minute in the video |
| `ProjectBench` | A shipped project with its reading list |
| `TimelineStrip` | Items along the months of the year |
| `TopList` | A ranked list with a reason per entry |
| `StatRow` | Two to four numbers with labels |
| `TrackPreview` | A song with artwork and a preview player |
| `FlyTo` | An instruction to move the camera to a building |

Every component that shows a fact takes an `itemId` prop. The function rejects a page whose item IDs were not in the retrieved set, which is the guard against invented content.

One point to confirm: OpenUI's docs show a component as a function returning JSX, which should cover any React component. `FlyTo` talks to the 3D scene through shared state and renders nothing, so no Three.js canvas has to live inside a generated page.

## Voice

Voice is how you talk to the station, and it never replaces the Netlify parts: the voice model only listens and speaks, and every answer is produced by the same function that serves typed questions.

### How a spoken question flows

1. The visitor presses the ON AIR button. A Netlify Function mints a short-lived client secret from OpenAI and the browser connects over WebRTC, as [OpenAI's Realtime guide](https://platform.openai.com/docs/guides/realtime) describes.
2. The voice model has one tool, `ask_registrar(question)`. It calls the tool for every question about the year.
3. The tool call hits the same Netlify Function as the typed box: search in Netlify Database, page composed through AI Gateway.
4. The function returns the page plus a one-sentence spoken summary. The page draws, the voice reads the sentence, the tower lights, and the camera flies.
5. The countdown uses the same voice: the stored script is sent as text to speak, one entry at a time, with a music preview between entries.

### Rules

- **Typed input is the default.** The request box works with no microphone and no OpenAI key.
- **Voice runs on Tarik's own OpenAI key**, held as a Netlify environment variable. Nothing in Netlify's AI Gateway docs indicates it carries live voice, so this one connection sits outside the gateway.
- **Sessions are capped at three minutes**, and a daily spending ceiling turns the ON AIR button off with a plain message when reached. The site must stay live and free through judging.
- **The voice stays in its lane.** Its instructions limit it to the visitor's year; anything else gets a short redirect.
- **Fallback with no key:** the browser's built-in speech recognition and speech synthesis drive the same tool. It sounds plainer and works in fewer browsers.

### Voice character

A late-night college radio host: warm, dry, brief. No celebrity or character imitation, and no name borrowed from film or television.

The model name to request should be read from OpenAI's current docs at build time; the guide's sample uses `gpt-realtime-2.1`.

## 3D art direction, Meshy and paprika3d

Meshy is the right tool for the buildings: it turns text or images into textured GLB models in about a minute each, and it has an MCP server Claude Code can drive ([Meshy docs](https://docs.meshy.ai/en)). The target is the general feel of cheerful campus-management games, a toy diorama seen from above, built from original designs.

### The look

- **Reference genre, not a reference game.** [Two Point Campus](https://store.steampowered.com/app/1649080/Two_Point_Campus/) is the mood: chunky, rounded, saturated, readable from a high camera. Its buildings, characters, logo and interface are not copied; every model comes from our own prompts and concept sheet.
- **Shapes:** thick walls, oversized roofs and doors, rounded corners, slightly squashed proportions. Each building has one exaggerated feature that says what it is: a giant book on the library, a gear on the workshop, a tower and ON AIR sign on the station.
- **Palette:** red brick walls, cream-white trim and columns, dark slate roofs, and one accent color per building (door, spire or flag) that is reused in that building's panels and pages.
- **Lighting:** one soft sun, soft shadows, baked ambient occlusion, a light fog at the edges of the quad. No realistic materials.
- **Life:** three or four small students walking looped paths, trees that sway, a blinking tower light, window lights that come on when a building has data.

### Asset pipeline

1. **Concept sheet.** Generate one image of all six buildings in the same style (through AI Gateway's image model). This is the style anchor.
2. **Image to 3D.** Crop each building from the sheet and send it to Meshy's image-to-3D with the same style suffix. Image input keeps the set more consistent than six separate text prompts.
3. **Low-poly pass.** Use the low-poly option or remesh each model to roughly 8,000 triangles for buildings and 1,500 for props.
4. **Export GLB**, then compress with glTF Transform (meshopt geometry, WebP textures at 1K). Target: whole campus under 6 MB.
5. **Audit** each file with paprika3d's GLB audit skill, then place it in the scene.
6. **Students:** generate one original figure, auto-rig it and apply a walk animation in Meshy, then tint copies.

### Asset list and Meshy cost

| Asset | Count | Notes |
| --- | --- | --- |
| Buildings (workshop, library, lecture hall, station, registrar) | 5 | Hero models, textured |
| Trophy case and quad centerpiece | 1 | Glass case on a plinth |
| Radio tower | 1 | Separate so its light can animate |
| Props (tree, bench, lamp, signpost, bike rack, hedge) | 6 | Instanced many times |
| Student figure | 1 | Rigged, one walk cycle |

Meshy's API prices a textured text-to-3D or image-to-3D model at 30 credits, the low-poly option at 10 more, remesh at 5, auto-rigging at 5 ([pricing](https://docs.meshy.ai/en/api/pricing), [API page](https://www.meshy.ai/api)). Fourteen assets with two or three attempts each lands around 1,000 to 1,500 credits.

The free plan's 100 credits a month will not cover that, and its outputs are CC BY 4.0 with attribution. Reviews of the plans put Pro at $20 a month for 1,000 credits with API and MCP access and ownership of outputs; confirm the current plan page before paying.

### Where paprika3d fits

paprika3d is a Claude Code plugin and MCP server that opens a Three.js or React Three Fiber page in headless Chrome so the agent can screenshot it, read the scene as data, test it and profile it ([repo](https://github.com/paprika3d/paprika3d)).

- **Use:** `threejs-screenshot`, `threejs-visual-regression`, `threejs-perf`, `threejs-glb-audit`, and the `claymation` or `papercraft` art-style skill as shader and lighting guidance.
- **Fallback:** its `procedural-buildings` and `ez-tree` skills can build any asset Meshy gets wrong, in code.
- **Do not use:** `/paprika3d:paprika-make` to design the product. That command runs its own references, look sheets and design doc for a game; this document is the design.

### Performance budget

- 50 frames per second or better on a 2021-class laptop with integrated graphics, checked with paprika3d's profiler.
- Under 150 draw calls; props instanced.
- First view in under 3 seconds on a normal connection: the ground and simple block shapes appear first, and models swap in as they load.

## Meshy prompt guide

Every asset uses the same prompt frame and the same style words, because Meshy's own guidance is that the first words carry the most weight and that a set stays consistent only when the style keywords never change ([prompting guide](https://docs.meshy.ai/en/webapp/guides/prompting), [text-to-3D tutorial](https://www.meshy.ai/tutorials/text-to-3d-model-tutorial)).

### Rules taken from Meshy's guidance

- **Order:** subject, then material, then art style, then technical constraints.
- **One object per prompt.** Scene descriptions fail; a building with its lawn, trees and people is three prompts.
- **Three to five descriptors.** Long lists of fine detail cause the model to drop parts of the prompt.
- **No separate negative field.** Exclusions go in the prompt as "no" or "without" phrases ([help article](https://help.meshy.ai/en/articles/9992028-how-to-use-negative-prompt-for-text-to-3d-i-can-t-find-any-text-input-to-enter-one)).
- **Describe shape language for stylized work:** round forms, exaggerated proportions.
- **Game assets:** add "game-ready", "clean edges" and "minimal geometry".
- **Limit:** 800 characters per prompt ([API reference](https://docs.meshy.ai/en/api/text-to-3d)).
- **No lettering.** Signs, clock numerals and book titles are left blank and added in code.

### The shared style suffix

Append this, unchanged, to every building and prop prompt:

```
stylized toy diorama style, chunky rounded shapes, exaggerated proportions, thick walls,
oversized roof, smooth matte clay-like surfaces, flat bright colors, low-poly, game-ready
asset, clean edges, minimal geometry, single isolated object, no text, no labels,
no people, no ground, no background
```

Shared texture prompt, where a texture prompt is used:

```
flat matte hand-painted colors, soft and clean, no gradients, no dirt, no weathering, no text
```

### Route A (preferred): image to 3D

Image input holds a set together better than text alone. Make one reference image per asset with the image model, all from the same frame, then send each to Meshy's image-to-3D.

Reference image frame:

```
A single [ASSET DESCRIPTION], three-quarter view from slightly above, centered,
plain white background, soft even lighting, no cast shadow, [SHARED STYLE SUFFIX]
```

Generate the library first and treat it as the style anchor: pass it as a reference image when generating the others so walls, roofs and color weight match.

| Image-to-3D setting | Value | Why |
| --- | --- | --- |
| `ai_model` | `latest` (Meshy 7.5) | Required for the low-poly option |
| `add_low_poly` | `true`, with `low_poly_detail` `high` for buildings and `low` for props | Returns a light mesh alongside the full one |
| `should_texture` | `true` | Textured GLB in one pass |
| `texture_resolution` | `2k` | Enough for a high camera; compressed to 1K later |
| `enable_pbr` | `false` | The look is flat and matte; fewer maps to download |
| `remove_lighting` | `true` | Keeps baked highlights out of the base color so scene lighting matches |
| `image_enhancement` | `true` | Default; switch to `false` only if it changes the style |
| `target_formats` | `["glb"]` | Only format the app loads |
| `origin_at` | `bottom` | Buildings sit on the ground without offsets |

Settings and names are from the [image-to-3D reference](https://docs.meshy.ai/en/api/image-to-3d).

### Route B: text to 3D prompts

Use these directly for text to 3D, or as the asset description inside the Route A image frame. Each ends with the shared style suffix.

| Asset | Prompt (before the suffix) |
| --- | --- |
| Workshop | A small red-brick architecture studio building with a dark slate sawtooth roof, one large cream-framed studio window, cream-white trim, a big round gear emblem on the front wall |
| Library | A small red-brick Georgian campus library with a dark slate roof, a white portico with four columns, a tall white central clock tower with a teal spire and a plain clock face with two hands and no numbers, cream-white trim |
| Lecture hall | A small red-brick Georgian lecture hall with a dark slate roof, a white colonnade of four columns across the front, a small white cupola with a purple dome, wide front steps |
| Radio station | A small red-brick college radio station building with a flat dark slate roof, a blank dark sign panel above a red-orange front door, two square windows, a small satellite dish on the roof |
| Radio tower | A tall thin radio antenna tower made of dark steel lattice, a red ball light at the top, a small concrete footing |
| Registrar | A small red-brick Georgian campus administration building with a dark slate hip roof, cream-white trim, a green front door, and a flagpole with a plain green pennant on the roof |
| Trophy case | A small red-brick campus gymnasium with a dark slate barrel-vaulted roof, cream-white trim, gold double doors, and one large gold trophy cup emblem above the entrance |
| Tree | A round stylized tree with one ball-shaped green canopy and a short brown trunk |
| Bench | A simple park bench with chunky wooden slats and rounded dark metal legs |
| Lamp post | A short campus lamp post with a round white globe on a dark green pole |
| Signpost | A wooden signpost with one blank rectangular sign board |
| Bike rack | A small metal bike rack with three rounded hoops |
| Hedge | A low rectangular hedge with rounded corners, bright green |
| Student | A small stylized African-American student character with dark brown skin, short curly black hair, a big round head, dot eyes, a plain hoodie and a backpack, standing in A-pose, single isolated character |

The building prompts describe types in the Howard-inspired layout (a Georgian red-brick library with a clock tower, a gym, an administration building). They name no real building, so the results are original designs. The stadium oval, the yard, the reservoir, the streets and the plain surrounding blocks are built in code, not generated.

For the student, set `pose_mode` to `a-pose`, then auto-rig and apply one walk animation. Make color variants by tinting in code, not by regenerating.

### The mascot

Tabs, Rabbit Hole U's mascot, is an original rabbit character: a chubby upright rabbit in a campus sweater with headphones around its neck, which ties the name to the radio station. It must not resemble any existing cartoon, film or brand rabbit; the bent ear, sweater and headphones are its own signature.

Text-to-3D prompt (also the asset description for the Route A image frame):

```
A chubby cartoon rabbit mascot standing upright on two legs, cream-white fur, long
upright ears with one ear bent at the tip, wearing a teal campus sweater with a plain
blank chest patch and large headphones resting around its neck, big round head, dot
eyes, short limbs, standing in A-pose, stylized toy mascot style, chunky rounded
shapes, exaggerated proportions, smooth matte clay-like surfaces, flat bright colors,
low-poly, game-ready asset, clean edges, single isolated character, no text, no
letters, no logo, no ground, no background
```

Voxel variant: keep the first three lines and replace everything from "stylized toy mascot style" with the voxel suffix above.

| Setting | Value |
| --- | --- |
| `pose_mode` | `a-pose`, so auto-rigging works |
| Low-poly target | About 4,000 triangles |
| Rigging | Auto-rig, then three animations: idle, walk, wave |
| Chest patch | Left blank; the "RHU" letters are added in code |

Where the mascot appears:

- Walks the campus paths on its own route, pausing at each building, and waves when the pointer comes near.
- Sits by the tower with headphones on while the station is on air.
- Hops in place during enrollment and other loading states.
- Stands on the transcript's share image and on the "nothing on file" page.

The mascot is also the guide. It leads the guided tour from building to building, and when a question is answered it walks to the building the answer came from while the camera follows. Clicking it gives one random fact from the year, generated from stored data.

The mascot's name is Tabs, after the forty open ones every rabbit hole leaves behind. Still to check: that the name is free to use for a mascot.

### If the campus goes voxel

Swap the shared suffix for this one and keep every subject line the same:

```
voxel art style, built from small cubes, blocky stepped edges, flat bright colors,
game-ready asset, single isolated object, no text, no labels, no people, no ground,
no background
```

### Accept or regenerate

Keep a model only if all of these hold. Otherwise regenerate with the same prompt before changing any words.

- [ ] Reads as the right building from a high three-quarter camera
- [ ] Wall thickness, roof overhang and color weight match the library
- [ ] No garbled lettering, no stray ground plane, no floating pieces
- [ ] One connected mesh, bottom flat at the origin
- [ ] Low-poly mesh is under about 8,000 triangles for a building and 1,500 for a prop
- [ ] Passes paprika3d's GLB audit after compression

Change one thing at a time when a prompt needs editing, and apply the same edit to every asset still to be generated.

## Architecture and stack

```
Browser (Vite + React + React Three Fiber, HeroUI panels, OpenUI renderer)
  |-- fetch --> Netlify Functions: ask, enroll, page, campus, voice-token, music-token
  |               |-- model calls --> Netlify AI Gateway (chat, tagging, reranking, page composition, Thesis Committee)
  |               |-- SQL ---------> Netlify Database (items, passages, courses, reading_lists, pages)
  |               |-- enroll ------> GitHub REST API
  |-- WebRTC audio --> OpenAI Realtime (after voice-token returns a short-lived secret)
  |-- previews -----> Apple Music (MusicKit on the Web, token from music-token)
  |-- embeds -------> YouTube player, Spotify episode embed, podcast RSS audio

Local ingest scripts (Python, run on Tarik's machine)
  YouTube playlists + transcripts, GitHub stars, Devpost, Spotify, Apple Music, RSS
  |-- write --> Netlify Database
```

The browser only ever talks to Netlify Functions, except for the voice audio stream, which runs browser to OpenAI after a function hands out a session token, and Apple Music previews, which play from Apple's servers.

| Layer | Choice | Reason |
| --- | --- | --- |
| App | Vite, React, TypeScript | Lightest route to a Netlify deploy; the Netlify Vite plugin runs the gateway and database locally |
| 3D | Three.js through React Three Fiber and drei | Component model fits six buildings and a panel; paprika3d tests it directly |
| Interface | HeroUI Pro for panels, the request box and the enroll form | Already owned; saves building controls |
| Generated pages | OpenUI (`@openuidev/react-lang`) with a custom library | The model composes pages from fixed, on-brand components |
| Server | Netlify Functions | Search, enrollment, page lookup, voice token |
| Model access | Netlify AI Gateway | Featured primitive; no provider keys to manage |
| Data | Netlify Database with Drizzle migrations | Featured primitive; items, passages, courses, pages |
| Voice | OpenAI Realtime over WebRTC, own key | Low-latency speech with tool calls |
| Music | MusicKit on the Web with an Apple developer token | Previews for any visitor |
| Assets | Meshy, glTF Transform | Generated once, compressed, committed |
| Ingest | Python scripts run locally | Transcript fetching fails from cloud servers |
| Auth | None | No accounts; visitor campuses are keyed by GitHub username and expire |

### Functions

| Function | Input | Does |
| --- | --- | --- |
| `ask` | campus ID, question | Classify, search, compose page, verify citations, store, return page and spoken summary |
| `enroll` | GitHub username | Fetch repos and stars, embed, cluster, write courses, reading lists and transcript |
| `page` | page ID | Return a stored page for a shared link |
| `campus` | campus ID | Return building contents and counts for the 3D scene |
| `voice-token` | none | Mint a short-lived OpenAI client secret, enforce the daily ceiling |
| `music-token` | none | Return the Apple developer token for MusicKit |

### Repository layout

```
src/scene/         campus, buildings, camera, students
src/panels/        building panels (HeroUI)
src/openui/        component library and renderer
src/station/       request box, voice session, countdown player
netlify/functions/ ask, enroll, page, campus, voice-token, music-token
netlify/database/migrations/
ingest/            local Python scripts, one per source
assets/            concept sheet, GLB files, compression script
docs/              this design, test results
```

## Product requirements

Each requirement has a check that either passes or fails. All of them are in scope for the submission.

### Campus and navigation

| ID | Requirement | Passes when |
| --- | --- | --- |
| C1 | The campus renders six buildings, a tower, props and walking students in one consistent style | paprika3d screenshot shows all assets loaded with no missing textures |
| C2 | Clicking a building flies the camera to it and opens its panel | Works by mouse, touch and keyboard (Tab and Enter) |
| C3 | Buildings with data have lit windows and a count badge; empty ones are dim and labeled | Visitor campus shows the lecture hall and trophy case dim with a "not enrolled" label |
| C4 | A guided tour visits every building in about ninety seconds | Runs start to finish with no input and can be stopped at any point |
| C5 | Meets the performance budget | 50 fps or better and under 3 seconds to first view, measured with paprika3d |
| C6 | Usable at phone width | Panels become full-screen sheets; campus stays interactive |
| C7 | Reduced motion is respected | With the system setting on, camera moves cut instead of fly |

### Buildings

| ID | Requirement | Passes when |
| --- | --- | --- |
| B1 | Workshop lists every shipped 2026 repo with date and reading list | Each project shows up to 8 earlier items with links |
| B2 | Library shows 2026 GitHub stars by topic shelf; the largest topic (AI, about 56% of stars in Tarik's earlier github-stars index) is split into specific sub-shelves (for example voice agents, MCP servers, browser automation) so no single shelf holds more than a quarter of the stars (Product Hunt dropped: test 9) | Shelves match course topics; no shelf exceeds 25% of the Library's stars; every card links out |
| B3 | Lecture hall lists videos by course and supports search by what was said | A search for a phrase returns the video and a link to the minute |
| B4 | Trophy case shows every Devpost entry with wins lit | Count and wins match the Devpost portfolio |
| B5 | Registrar shows the course catalog and issues the transcript | Transcript opens as its own page with a shareable link |
| B6 | Station shows all six rooms described above | Each room opens and shows content or an "off the air" label |
| B7 | The Library's second wing holds 2026 audiobooks from Audible: cover, title, author, narrator, length, genre, date added, Plus Catalog borrows labeled "borrowed" if the export flags them; the wing header shows hours listened in 2026 from Audible's listening stats (23.5 h at test time), with a month-by-month bar that the Time lens reuses; books feed courses, reading lists (U5 trails), the Time lens and the Thesis Committee like any other item | Book count matches the export, hours match the listening stats; every card links to the book's Audible page |

### Retrieval and generated pages

| ID | Requirement | Passes when |
| --- | --- | --- |
| R1 | Any typed question returns a generated page built from the component library | Ten test questions each return a valid page |
| R2 | Every fact on a page links to a stored item | The citation check rejects a page with an unknown item ID |
| R3 | A question with no supporting data says so | "What did I learn about underwater welding" returns a short "nothing on file" page |
| R4 | Pages are stored and reachable by link | Opening a page link in a private window shows the same page |
| R5 | Date and source filters work | "Videos from March" returns only March videos |
| R6 | A typed answer appears within 8 seconds | Measured on the deployed site |
| R7 | Courses are generated from clusters, 6 to 12 per campus, each with a code, title and blurb | Owner campus shows a catalog where every course has at least four items |

### Radio station and voice

| ID | Requirement | Passes when |
| --- | --- | --- |
| S1 | The request box works without a microphone | Full flow completed with mic permission denied |
| S2 | ON AIR starts a voice session that answers through the `ask` function | Spoken question produces the same page as the typed one |
| S3 | The tower lights and the camera flies to the source building on each answer | Visible on three different questions |
| S4 | The countdown plays ten entries with a spoken line each and a 30-second Apple Music preview between them. The ten are Tarik's top tracks of 2026, scored from times aired on Rhythm Lab plus whether he bought the track in 2026 (plays alone are too flat: the most-aired track aired 3 times); the score per entry is shown on its card | Plays end to end; can be paused and skipped; each entry's score traces to airplay and purchase rows |
| S5 | Voice sessions end at three minutes and a daily ceiling disables voice | Button shows a plain message once the ceiling is hit |
| S6 | The record wall plays 30-second previews with Apple Music attribution | Previews play for a visitor with no Apple account |
| S7 | Without an OpenAI key, voice falls back to browser speech | With the key removed, ON AIR still answers in supported browsers |
| S8 | The station holds the Rhythm Lab crate: every track aired on Rhythm Lab Radio in 2026 (from the full show playlists if supplied: 39 shows, 1,101 plays, 1,038 distinct tracks; otherwise the 637-track new-release CSV), grouped by month first aired, each with a 30-second Apple Music preview matched by artist and title; confirmed 2026 releases are tagged "New in 2026", catalog and special-show picks "From the crate"; unmatched tracks show a search link instead of a player | Track count equals the imported CSV; at least 90% of tracks have a working preview; every card shows artist, title and first-aired date |
| S9 | "Bought → on air" trails: for each aired track Tarik also bought on Apple in 2026 (matched by artist and title), the station shows the purchase date, the first-aired date and the days between; these pairs also appear as U5 trails from the record store purchase to the station | Every pair shown traces to one purchase row and one airplay row; the overlap count matches a query on the database |
| S10 | The station's year card is Rhythm Lab 2026 Wrapped, rebuilt from the database rather than copied: shows aired, songs played, distinct tracks, share new to the show, most-played artists, debut artists, releases and labels of the year, new music by month, and the five themed specials (each special also becomes a course in the catalog, e.g. West Coast Jazz, Chicago Jazz). Wording and section order follow Tarik's reference `docs/reference/rhythm-lab-2026-wrapped.html` | Every number on the card is computed by a query on imported airplay rows and matches the reference page, or the difference is explained on the card |

### Media playback and mobile

| ID | Requirement | Passes when |
| --- | --- | --- |
| M1 | YouTube videos play inside the lecture hall panel with the official embedded player, starting at the cited second | Clicking a lecture moment plays from that timestamp without leaving the page |
| M2 | A video whose owner disabled embedding falls back to a link | The card shows "Watch on YouTube" and no broken player |
| M3 | Episodes of Rhythm Lab Radio and This Bites play in full from their public feeds in a built-in audio player with seek, skip 15 seconds and speed | An episode plays end to end and seeking works |
| M4 | Saved Spotify episodes play through Spotify's embedded player | The embed loads and plays; what a signed-out visitor hears is recorded in the test results |
| M5 | Audio continues in a persistent mini-player while moving between buildings | Start an episode, open three other buildings, audio never restarts |
| M6 | Only one thing plays at a time | Starting a video, a song preview or the voice pauses the episode, and it resumes afterward |
| M7 | On phones, panels are bottom sheets with three positions: peek, half and full | Sheet drags between positions and the campus stays tappable above it |
| M8 | On phones, a building list sits in the sheet for anyone who finds the 3D targets small | Every building opens from the list |
| M9 | Touch targets are at least 44 px and text inputs use 16 px type | No zoom on focus in iOS Safari; all controls reachable by thumb |
| M10 | The phone scene uses lighter settings | Shadows off or reduced, pixel ratio capped at 2, 30 fps or better on a mid-range phone |
| M11 | Voice works in mobile Safari and Chrome after a tap | ON AIR starts audio only from a user gesture and shows a clear message if the mic is denied |
| M12 | Layout respects notches and the home indicator | Request bar and mini-player sit above the safe area |

### Exploration

| ID | Requirement | Passes when |
| --- | --- | --- |
| X1 | Orbit view rotates, zooms and pans with mouse and touch, within limits | Camera cannot go below ground or lose the campus |
| X2 | A view switcher offers Orbit, Walk with Tabs and First person | Each mode starts and exits cleanly; Escape returns to orbit |
| X3 | Walk with Tabs moves the mascot with keys or an on-screen stick, camera following | Tabs walks the yard end to end with a walk animation and no sliding |
| X4 | Walking up to a building's door opens its panel | Works for all six buildings in both walking modes |
| X5 | Players cannot pass through buildings or leave the campus | Collision holds along every wall and at the scene edge |
| X6 | First person uses pointer lock on desktop and drag-to-look on phones | Look and move work together on both |
| X7 | The layout matches the Howard-inspired plan and carries the About line | Six buildings sit as in the layout table; no university logo or map artwork appears |

### Bookstore

| ID | Requirement |
| --- | --- |
| K1 | A bookstore building stands beside the main gate, is clickable in Orbit view and can be walked into in the two walking views. |
| K2 | Its panel lists seven merch items, each with a product photo, name and price. |
| K3 | "Try it on Tabs" changes Tabs's outfit within one second and the outfit persists across view modes until changed or reset. |
| K4 | "Buy" opens the matching Quick Store product page in a new tab; the app holds no checkout, payment or order code. |
| K5 | The seal appears on Tabs's default sweater, the main gate sign and the transcript. |
| K6 | The bookstore works on a phone: the shelf is one column and the try-on button is reachable with a thumb. |
| K7 | The About panel states that merch is sold and fulfilled by Printful through a separate store. |

### Enrollment (visitors)

| ID | Requirement | Passes when |
| --- | --- | --- |
| E1 | A GitHub username produces a visitor campus in under 60 seconds | Timed on three real usernames of different sizes |
| E2 | Progress is shown while enrolling | Steps appear as they finish: repos, stars, courses, transcript |
| E3 | A bad or empty username fails clearly | Unknown user and user with no 2026 activity each show a specific message |
| E4 | Repeat enrollments are served from storage | Second request for the same username returns in under 2 seconds |
| E5 | Visitor data expires | Rows older than seven days are deleted by a scheduled function |
| E6 | Enrollment is rate limited | More than five enrollments a minute are queued with a message |

### Ingest (owner)

| ID | Requirement | Passes when |
| --- | --- | --- |
| I1 | One script per source, safe to run twice | Second run changes no row counts |
| I2 | Transcripts are stored as timestamped passages | A passage row links to the right second of its video |
| I3 | A summary report prints counts per source and items skipped | Report lists videos with no transcript |
| I4 | Secrets stay out of the repository | Repository scan finds no keys |

### Quality and submission

| ID | Requirement | Passes when |
| --- | --- | --- |
| Q1 | No console errors on the deployed site | Checked in Chrome, Safari and Firefox |
| Q2 | Loading and error states exist for every network call | Each function forced to fail shows a message, not a blank panel |
| Q3 | An About panel credits data sources, Meshy, Apple Music, OpenUI and Netlify primitives | Visible from the main screen |
| Q4 | The share image for a transcript link shows the degree title, drawn per campus by a Netlify Edge Function (added 2026-12-14) | Link preview renders in a messaging app for the owner campus and one visitor campus, each with its own title and card |
| Q5 | Every generated prose surface passes a writing-quality gate before it is stored: WRHU PA lines, countdown script, Thesis Committee reports and degree citation, transcript text, course blurbs. The gate is sloplint (MIT, vendored with its LICENSE file and credited in the About panel): score 25 or lower and no em or en dashes; a failing text gets one rewrite with the flagged problems, then falls back to a plain template built from the same counts | A seeded AI-sounding PA line is caught and rewritten; every stored prose row has a score of 25 or lower |

### Netlify primitives on show (added 2026-12-14)

Judges score use of AI Gateway and Netlify Database, so the app makes both visible instead of leaving them behind the scenes. Decision record: `docs/decisions/002-netlify-primitives-on-show.md`.

| ID | Requirement | Passes when |
| --- | --- | --- |
| N1 | Every generated page and typed or spoken answer shows a gateway receipt: model, provider, tokens in and out, time taken and cost, styled as a station log slip ("via Netlify AI Gateway · claude-sonnet-5-5 · 1,240 tokens · 2.5 s · $0.004") | Ten test questions each show a receipt whose token counts match the provider's usage fields; prices come from the gateway's providers endpoint, cached, never hard-coded |
| N2 | The transcript carries a colophon: total cost to build this campus, number of providers, number of gateway calls, "no API keys in this codebase" | The colophon total equals the sum of that campus's stored receipts |
| N3 | The year is a migration history: owner ingest writes its data as DML migration files that Netlify applies on deploy; the About panel shows how many migrations built the campus and the Registrar shows the year growing migration by migration | The count shown equals the number of applied migrations; no owner data is written to production any other way |
| N4 | The radio station has a request line: every question is stored, the station shows "Top requests this week" and "Last 5 on air" live from Netlify Database, and a repeated question is served from its stored page, tagged "from the stacks" | A repeated question returns in under 1 second with the tag and no gateway call; the two lists update within one request |
| N5 | Voice lookups run through the gateway and the database: the voice model runs on OpenAI Realtime with Tarik's key (the gateway serves no realtime or speech models, checked 2026-12-14), and every tool call it makes is a Netlify Function using the gateway and database, with its own receipt. The About panel states this split plainly | A spoken question shows at least one receipt; the About panel text names the split |
| N6 | A Thesis Committee grants each campus's degree: three or four professors from different providers, all through AI Gateway (chair: Claude, writes the citation and degree title; Professor of Craft: GPT, judges what was shipped; Professor of Curiosity: Gemini, judges what was read, watched and heard; outside examiner: an OpenRouter-served model such as DeepSeek, the skeptic). Each writes a two-line examiner's report and votes cum laude, magna or summa; the chair tallies and writes the degree. The transcript shows each seat's report, vote and receipt as four examiner cards. In 3D, the committee sits in the Registrar when a degree is granted: the existing student model reused four times, tinted into four gown colors in code with a mortarboard prop, plus one extra Meshy clip (a nod or clap) on the vote, about 3 credits, not new models. Runs once per campus, owner and visitor | Owner campus and one visitor campus each show four (at least three, if the OpenRouter route fails) distinct providers, a vote per seat and a tally that matches the votes |
| N7 | A second examiner checks every generated page before it is shown: a cheap model from a different provider than the page's author confirms each cited fact matches its item's text; a page with a mismatch is regenerated once, then shown without the failing block. The receipt says "checked by a second examiner" and names its model | A seeded page with one deliberately wrong fact is caught and that block is removed; ten normal questions pass with the check on the receipt |

## Claude Code setup

Four installs give Claude Code what it needs: Netlify's skills and MCP server, paprika3d for the 3D scene, Meshy's MCP server for assets, and two Three.js skills for lighting and performance. Run them in the new project folder before any code is written.

### 1. Netlify skills and MCP server

The one-command route signs in, installs Netlify's agent skills, adds the Netlify MCP server and links the folder to a Netlify project ([setup guide](https://docs.netlify.com/build/build-with-ai/agent-setup-guides/set-up-claude-code-for-netlify/)):

```bash
npx netlify@latest init
```

To install the pieces separately:

```bash
# all Netlify skills into .claude/skills/
npx -y skills add netlify/context-and-tools --skill '*' --yes --agent claude-code

# Netlify MCP server (remote)
claude mcp add --transport http netlify https://mcp.netlify.com/mcp
```

Or as a Claude Code plugin, which bundles the skills and the MCP server ([repo](https://github.com/netlify/context-and-tools)):

```
/plugin marketplace add netlify/context-and-tools
/plugin install netlify-skills@netlify-context-and-tools
```

| Netlify skill | Used for |
| --- | --- |
| `netlify-ai-gateway` | Calling models through the gateway with the official SDKs |
| `netlify-database` | Postgres setup, Drizzle, migrations |
| `netlify-functions` | The six functions, including streaming and scheduled ones |
| `netlify-frameworks` | The Vite setup and local dev plugin |
| `netlify-config` | `netlify.toml`, environment variables, redirects for page links |
| `netlify-caching` | Caching GLB files and stored pages at the CDN |
| `netlify-deploy` | Linking the site and the production deploy |

### 2. paprika3d

Requires Google Chrome, Node 20.11 or later and Claude Code 2.1.118 or later ([install page](https://paprika3d.com/docs/install)).

```bash
claude plugin marketplace add Keeno-Corp/paprika3d
claude plugin install paprika3d@paprika3d

# per-task skills: screenshot, visual regression, perf, GLB audit, art styles, procedural assets
npx skills add Keeno-Corp/paprika3d
```

### 3. Meshy MCP server

Remote server with sign-in ([Meshy remote MCP](https://docs.meshy.ai/en/api/remote-mcp)):

```bash
claude mcp add -s user --transport http meshy https://mcp.meshy.ai/mcp
# then run /mcp in Claude Code, select meshy, choose Authenticate
```

Or the local server with an API key ([Meshy local MCP](https://docs.meshy.ai/en/api/local-mcp)):

```bash
claude mcp add -s user meshy --env MESHY_API_KEY=msy_YOUR_API_KEY -- npx -y @meshy-ai/meshy-mcp-server
```

### 4. Two Three.js skills for render polish

[threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) is an MIT-licensed set of nine agent skills for Three.js browser games. Two of them are installed here; the other seven are left out on purpose.

| Skill | Decision | Reason |
| --- | --- | --- |
| `threejs-aaa-graphics-builder` | Install | Lighting, materials, render polish and art budgets, which bear on the polish score |
| `threejs-debug-profiler` | Install | Guidance on fixing draw-call, texture, memory and mobile problems that paprika3d measures |
| `threejs-game-ui-designer` | Leave out | Written for game HUDs; panels are built in HeroUI |
| `threejs-qa-release` | Leave out | Duplicates paprika3d's screenshots and tests |
| `threejs-game-director` | Leave out | Runs its own build process over this design |
| `threejs-gameplay-systems` | Leave out | Game loop, physics and controls; the campus has none |
| `threejs-3d-generator` | Leave out | Uses Tripo; a second generator means a second art style |
| `threejs-image-generator`, `threejs-audio-generator` | Leave out | Need Gemini and ElevenLabs keys and bypass AI Gateway |

The repo's one-line installer adds all nine skills globally, so install by hand instead:

```bash
git clone https://github.com/majidmanzarpour/threejs-game-skills /tmp/threejs-game-skills
# copy only these two skill folders into the project (confirm the folder names with ls first)
mkdir -p .claude/skills
cp -r /tmp/threejs-game-skills/skills/threejs-aaa-graphics-builder .claude/skills/
cp -r /tmp/threejs-game-skills/skills/threejs-debug-profiler .claude/skills/
```

These skills target plain Three.js and the repo does not mention React Three Fiber. Their lighting and performance advice applies; their code patterns need translating into React Three Fiber components.

### 5. Already in place

- The Superpowers plugin (obra/superpowers), for planning, test-first work, debugging and review. Install commands are in `docs/setup.md`.
- Context7, for current docs on OpenUI, React Three Fiber, MusicKit and the OpenAI Realtime API. Claude Code should look these up and not rely on memory.

### Keys and environment variables

| Variable | Where | For |
| --- | --- | --- |
| AI Gateway keys and base URLs | Injected by Netlify | All model calls |
| Database connection | Provisioned by Netlify | `@netlify/database` |
| `OPENAI_REALTIME_KEY` | Netlify env | Voice only; named separately so it never overrides the gateway's `OPENAI_API_KEY` |
| `GITHUB_TOKEN` | Netlify env and local | Higher rate limit for enrollment; private repos for owner ingest |
| `APPLE_MUSIC_KEY_ID`, `APPLE_TEAM_ID`, `APPLE_MUSIC_PRIVATE_KEY` | Netlify env | Signing the MusicKit developer token |
| `YOUTUBE_API_KEY` | Local only | Playlist listing |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Local only | Saved episodes |

Netlify never overrides a key you set yourself, so setting `OPENAI_API_KEY` by hand would route OpenAI calls around the gateway. The voice key uses a different name for that reason.

### Kickoff prompt for Claude Code

The kickoff prompt lives in `KICKOFF.md` at the repo root. It is the only copy.

## Tests to run before building

Eleven short tests settle every open technical question. Each has a named fallback, so no result stops the project; the results only choose which path the build takes.

| # | Test | Pass means | If it fails |
| --- | --- | --- | --- |
| 1 | Deploy an empty site, then call a chat model through AI Gateway from a function | Gateway is active | Nothing proceeds until this works; check that AI features are enabled for the team |
| 2 | Request a streamed response through the gateway | Pages can draw progressively | Pages appear whole with a loading state |
| 3 | Call the OpenAI embeddings endpoint through the gateway's base URL | Vector search uses gateway embeddings | Full-text search plus model rerank; topic tags for clustering |
| 4 | Run a migration containing `create extension if not exists vector` | pgvector with an HNSW index | Embeddings stored as `real[]`, similarity computed in the function |
| 5 | Define two OpenUI components, generate a page through the gateway, render it | The page format works end to end | Model returns JSON matching the same schemas, rendered by a small switch |
| 6 | Mint a Realtime client secret in a function and hold a ten-second voice exchange with one tool call | Live voice works | Browser speech recognition and synthesis |
| 7 | Fetch one YouTube transcript locally and one Apple Music Replay summary | Ingest paths work | Missing transcript: title and description. Missing Replay: a hand-picked playlist by catalog ID |
| 8 | Generate one building with Meshy from a concept image, compress it, load it in a bare scene | Asset pipeline works and the style holds | Build that asset with paprika3d's procedural skills |
| 9 | Query Product Hunt for own voted posts with a personal token | Upvotes load, with or without a vote date | Library ships with stars only |
| 12 | Export Tarik's 2026 Audible library locally with audible-cli (`audible quickstart` login run by Tarik, then `audible library export --format json --start-date 2026-01-01`) | Export returns 2026 titles with dates, runtime and authors | Amazon's official data export; if it has not arrived by the build's import step, a hand-entered list of 2026 books |

Two tests cover media playback:

- **Test 10:** embed one YouTube video with a start time and one with embedding disabled. Pass means the player starts at the right second; the disabled one confirms the link fallback.
- **Test 11:** load a Spotify episode embed in a private window. The result decides the wording on saved-episode cards: "Play episode" if it plays in full, "Preview, open in Spotify for the rest" if not.

Results go in `docs/test-results.md` with the date and the path chosen for each.

## Build sequence

The order puts data and retrieval first, because every building, page and broadcast depends on rows existing. Assets and ingest run alongside the code because they wait on other services, not on the app.

1. **Setup.** New repo and Netlify project, the installs in `docs/setup.md`, empty production deploy, environment variables.
2. **The eleven tests.** Record results and the path chosen for each.
3. **Schema and ingest.** Migrations, then one ingest script per source, then the summary report. Owner data is in the database.
4. **Start asset generation in parallel.** Concept sheet, then Meshy models, compression and audit. Blocks only step 7.
5. **Retrieval and the `ask` function.** Hybrid search, citation check, stored pages. Verified with ten test questions before any interface exists.
6. **Courses, reading lists and transcript.** Clustering, naming, credits, degree title, transcript page with its own link.
7. **Campus scene.** Ground, camera, simple block buildings first, then swap in the models, props, students and lighting. Screenshot and profile with paprika3d after each change.
8. **Building panels.** Workshop, library, lecture hall, trophy case, registrar and the bookstore with Tabs's outfits, each reading from the `campus` function.
9. **OpenUI library and page renderer.** The eleven components, styled to the campus palette, wired to the request box.
10. **Radio station.** Rooms, record wall with MusicKit previews, program log, then the countdown script and player.
11. **Voice.** Token function, session, the `ask_registrar` tool, tower light and camera cue, session cap and spending ceiling, browser fallback.
12. **Visitor enrollment.** `enroll` function, progress steps, error cases, rate limit, expiry job.
13. **Guided tour, About panel, share image.**
14. **Full pass against the requirements table.** Every ID checked on the deployed site in three browsers and at phone width.
15. **Final production deploy, then submit.** No deploy after submission.

Step 5 is the one to protect: if `ask` returns a correct, cited page from the command line, everything after it is presentation.

## Risks, what is real, and open questions

### Risks

| Risk | Effect | Response |
| --- | --- | --- |
| AI Gateway's free rate limit (90 credits a minute, team-wide) is hit during judging | Enrollment or answers stall | Stored results for repeats, a queue with a visible message, and a credit pack bought before submitting |
| Voice minutes on a public site run up the OpenAI bill | Cost | Three-minute sessions, daily ceiling, typed default |
| Meshy models come out in mismatched styles | Polish score drops | Image-to-3D from one concept sheet; procedural fallback for any outlier; one shared lighting and material pass |
| Generated pages state things the data does not support | Trust | Item ID check on every page; "nothing on file" page when retrieval is empty |
| YouTube transcript fetching is blocked or changes | Thin lecture hall | Ingest runs early and locally; missing videos fall back to title and description |
| The campus reads as a city clone at first glance | Creativity score drops | Six function buildings, not one per item; the transcript and courses are shown in the first ten seconds |
| Database compute units on the free plan run out | Site slows or stops | Sleep on inactivity on; stored pages served from the CDN cache |
| The look drifts too close to a commercial game | Legal and judging risk | Original concept sheet and prompts; no reuse of that game's names, characters, logo or interface |

### What is live and what is prepared

| Part | Live at request time | Prepared ahead |
| --- | --- | --- |
| Requested pages | Yes: search and composition on every question |  |
| Visitor enrollment | Yes: fetched, embedded and generated live |  |
| Owner courses, reading lists, transcript |  | Generated once from real data and stored |
| Countdown script and program log |  | Generated once and stored; spoken live |
| Owner data from YouTube, Devpost, Spotify, Apple Music |  | Imported once by local scripts |
| 3D models |  | Generated once with Meshy and committed |
| Voice | Yes |  |

Nothing is mocked. The About panel states which parts are prepared ahead.

### Open questions for Tarik

- [ ] Which YouTube playlists go in, and are any private? Private ones must be switched to unlisted for the import.
- [ ] Are transcripts or scripts available for This Bites and Rhythm Lab Radio episodes?
- [ ] Is a Meshy Pro month acceptable for the asset budget?
- [ ] Is a small OpenAI spend for voice during the judging window acceptable, and what daily ceiling?
- [ ] Should private GitHub repos appear in the workshop by name, or be counted without names?
- [ ] Name decided: Rabbit Hole U. Each campus carries its owner and year, as in "Rabbit Hole U, Moody campus, Class of 2026", and the radio station's call letters are WRHU. Still to check: that the name is free to use.
- [ ] Which GitHub account and Devpost portfolio are the sources (Devpost: tarikmoody)?

## Submission checklist

The form asks for name and email, app name, a one-line description, the live Netlify URL, Netlify team, theme, primitive used, and a line on how the app uses it; a code link is optional.

- [ ] Every requirement ID passes on the deployed site
- [ ] The official rules page has been read for anything the main page omits: [netlify.com/unwrapped/rules](https://www.netlify.com/unwrapped/rules/)
- [ ] AI Gateway credits topped up; database compute checked
- [ ] Voice ceiling set; typed path tested with the OpenAI key removed
- [ ] Final production deploy done, and no further deploys planned
- [ ] Form filled in:

| Field | Entry |
| --- | --- |
| App name | Rabbit Hole U |
| One-line description | Your year as a 3D campus: everything you shipped, read, watched and heard, with a radio station that answers questions about it and a transcript of what you learned. |
| Theme | Year in review |
| Primitive used | Netlify AI Gateway and Netlify Database |
| How it uses them | Netlify Database stores the whole year as full-text-searchable passages, shipped as a visible migration history, plus every generated page and a live request line. AI Gateway routes four providers with no API keys: it tags and reranks the year, writes the course catalog, reading lists and countdown, convenes a cross-provider Thesis Committee that grants the degree, and builds a new page for any question, each with an on-screen receipt. |

## Sources

Pages opened on Dec 11 and 12, 2026.

- [Netlify Unwrapped](https://www.netlify.com/unwrapped/): theme, dates, rules, judging, prizes
- [Netlify AI Gateway overview](https://docs.netlify.com/build/ai-gateway/overview/): models, injected keys, rate limits, limitations
- [Netlify Database](https://docs.netlify.com/build/data-and-storage/netlify-database/), [getting started](https://docs.netlify.com/build/data-and-storage/netlify-database/getting-started/), [API reference](https://docs.netlify.com/build/data-and-storage/netlify-database/api/), [billing and limits](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/)
- [Set up Claude Code for Netlify](https://docs.netlify.com/build/build-with-ai/agent-setup-guides/set-up-claude-code-for-netlify/) and [netlify/context-and-tools](https://github.com/netlify/context-and-tools): skills, plugin, MCP server
- [OpenUI docs](https://www.openui.com/docs) and [defining components](https://www.openui.com/docs/openui-lang/defining-components)
- [Meshy docs](https://docs.meshy.ai/en), [API pricing](https://docs.meshy.ai/en/api/pricing), [remote MCP](https://docs.meshy.ai/en/api/remote-mcp), [local MCP](https://docs.meshy.ai/en/api/local-mcp)
- [paprika3d install](https://paprika3d.com/docs/install) and [repository](https://github.com/paprika3d/paprika3d)
- [Spotify Web API changes, Nov 2024](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api) and [February 2026 migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
- [Apple MusicKit](https://developer.apple.com/musickit)
- [OpenAI Realtime guide](https://platform.openai.com/docs/guides/realtime)
- [youtube-transcript-api](https://pypi.org/project/youtube_transcript_api): cloud IP blocking notice
- [Product Hunt API docs](https://www.producthunt.com/v2/docs)

Not opened directly and worth confirming before relying on them: Meshy's plan prices and licence terms (taken from third-party reviews), and the Apple Music Replay endpoint's exact path.

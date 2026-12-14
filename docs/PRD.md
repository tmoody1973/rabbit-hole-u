# Rabbit Hole U: PRD

Product requirements for the Netlify Unwrapped Week 2 entry. Submissions close Monday, Dec 14, 2026 at 11:59pm PT.

This file is the short form: what to build, in what order, and what "done" means. It is copied from the full design doc, which also covers the experience, data sources, retrieval, AI Gateway, voice, 3D art direction and architecture:

`docs/superpowers/specs/2026-12-12-rabbit-hole-u-design.md`

Last synced with the design doc and `docs/test-results.md` on 2026-12-14. Decisions since the first draft live in `docs/decisions/`.

If the two disagree, the full design doc wins. Fix this file to match.

## Summary

Rabbit Hole U is a year in review built as a small 3D university campus: everything Tarik shipped, read, watched and listened to in 2026 lives in six buildings, and a campus radio station answers questions about the year by voice. It is the Week 2 entry for Netlify Unwrapped (theme: work tools or year in review).

The year-in-review document is a transcript: courses taken, projects shipped, and the degree accidentally earned. Courses are not hand-written. They come from full-text search over the year's material stored in Netlify Database, reranked and tagged by models through Netlify AI Gateway, and every page a visitor sees is composed through the gateway. A cross-provider Thesis Committee grants the degree.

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
- Tarik's campus shows a full year across all its sources, with every claim linking back to the original item.
- Netlify Database and AI Gateway do the visible work, and show it: retrieval, course catalog, reading lists, transcript, countdown script and every requested page, each with an on-screen receipt.
- The radio station answers questions by voice and by typing, and plays a generated year-end countdown.
- One consistent toy-diorama look, as a full-bleed world with a tilt-shift miniature effect in Orbit view (decision 001), that holds 50 frames per second or better on a mid-range laptop.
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

### Netlify primitives on show (added 2026-12-14, decision 002)

| ID | Requirement | Passes when |
| --- | --- | --- |
| N1 | Every generated page and typed or spoken answer shows a gateway receipt: model, provider, tokens in and out, time taken and cost, styled as a station log slip ("via Netlify AI Gateway · claude-sonnet-5-5 · 1,240 tokens · 2.5 s · $0.004") | Ten test questions each show a receipt whose token counts match the provider's usage fields; prices come from the gateway's providers endpoint, cached, never hard-coded |
| N2 | The transcript carries a colophon: total cost to build this campus, number of providers, number of gateway calls, "no API keys in this codebase" | The colophon total equals the sum of that campus's stored receipts |
| N3 | The year is a migration history: owner ingest writes its data as DML migration files that Netlify applies on deploy; the About panel shows how many migrations built the campus and the Registrar shows the year growing migration by migration | The count shown equals the number of applied migrations; no owner data is written to production any other way |
| N4 | The radio station has a request line: every question is stored, the station shows "Top requests this week" and "Last 5 on air" live from Netlify Database, and a repeated question is served from its stored page, tagged "from the stacks" | A repeated question returns in under 1 second with the tag and no gateway call; the two lists update within one request |
| N5 | Voice lookups run through the gateway and the database: the voice model runs on OpenAI Realtime with Tarik's key (the gateway serves no realtime or speech models, checked 2026-12-14), and every tool call it makes is a Netlify Function using the gateway and database, with its own receipt. The About panel states this split plainly | A spoken question shows at least one receipt; the About panel text names the split |
| N6 | A Thesis Committee grants each campus's degree: three or four professors from different providers, all through AI Gateway (chair: Claude, writes the citation and degree title; Professor of Craft: GPT, judges what was shipped; Professor of Curiosity: Gemini, judges what was read, watched and heard; outside examiner: an OpenRouter-served model such as DeepSeek, the skeptic). Each writes a two-line examiner's report and votes cum laude, magna or summa; the chair tallies and writes the degree. The transcript shows each seat's report, vote and receipt as four examiner cards. In 3D, the committee sits in the Registrar when a degree is granted: the existing student model reused four times, tinted into four gown colors in code with a mortarboard prop, plus one extra Meshy clip (a nod or clap) on the vote, about 3 credits, not new models. Runs once per campus, owner and visitor | Owner campus and one visitor campus each show four (at least three, if the OpenRouter route fails) distinct providers, a vote per seat and a tally that matches the votes |
| N7 | A second examiner checks every generated page before it is shown: a cheap model from a different provider than the page's author confirms each cited fact matches its item's text; a page with a mismatch is regenerated once, then shown without the failing block. The receipt says "checked by a second examiner" and names its model | A seeded page with one deliberately wrong fact is caught and that block is removed; ten normal questions pass with the check on the receipt |

## Tests run before building (2026-12-14)

Full results and evidence: `docs/test-results.md`.

| # | Test | Result | Path taken |
| --- | --- | --- | --- |
| 1 | Chat model through AI Gateway from a deployed function | Pass | Gateway is the model path |
| 2 | Streamed response through the gateway | Pass | Pages can draw progressively |
| 3 | Embeddings through the gateway | Fail | Full-text search plus model rerank; topic tags for courses and reading lists |
| 4 | `create extension if not exists vector` migration | Pass | Database works from functions; vector available but unused |
| 5 | Two OpenUI components, page through the gateway, rendered | Pass | OpenUI with a server citation check |
| 6 | Realtime voice with one tool call | Pending | |
| 7 | YouTube transcript and Apple Music Replay | Pending | Apple developer token verified |
| 8 | One Meshy building, compressed, in a bare scene | Pass | 146 KB library model; image-to-3D for all buildings |
| 9 | Product Hunt own votes | Fail | Library ships with GitHub stars only |
| 12 | Audible 2026 library export via audible-cli | Pending | Needs Tarik's one-time `audible quickstart` login |
| 10 | YouTube embed with start time, and embedding disabled | Pass, with caveat | "Watch on YouTube" link on error or stall |
| 11 | Spotify episode embed signed out | Limited preview | Cards say "Preview, open in Spotify for the rest" |

Also checked: all four Thesis Committee providers (Anthropic, OpenAI, Gemini, OpenRouter) answer through the gateway.

## Build sequence

The order puts data and retrieval first, because every building, page and broadcast depends on rows existing. Assets and ingest run alongside the code because they wait on other services, not on the app.

1. **Setup.** New repo and Netlify project, the installs in `docs/setup.md`, empty production deploy, environment variables.
2. **The eleven tests.** Record results and the path chosen for each. (Done except 6 and 7.)
3. **Schema and ingest.** Migrations, then one ingest script per source that writes its rows as DML migration files (N3), then the summary report. Owner data is in the database.
4. **Start asset generation in parallel.** Concept sheet, then Meshy models, compression and audit. Blocks only step 7.
5. **Retrieval and the `ask` function.** Full-text search plus rerank, citation check, second examiner (N7), stored pages and the request line (N4), receipts recorded for every call (N1). Verified with ten test questions before any interface exists.
6. **Courses, reading lists and transcript.** Topic tagging and grouping, naming, credits, the Thesis Committee and degree (N6), the colophon (N2), transcript page with its own link.
7. **Campus scene.** Ground, camera, simple block buildings first, then swap in the models, props, students and lighting. Screenshot and profile with paprika3d after each change.
8. **Building panels.** Workshop, library, lecture hall, trophy case, registrar and the bookstore with Tabs's outfits, each reading from the `campus` function.
9. **OpenUI library and page renderer.** The eleven components, styled to the campus palette, wired to the request box.
10. **Radio station.** Rooms, record wall with MusicKit previews, program log, then the countdown script and player.
11. **Voice.** Token function, session, the `ask_registrar` tool running through the gateway and database with receipts (N5), tower light and camera cue, session cap and spending ceiling, browser fallback.
12. **Visitor enrollment.** `enroll` function, progress steps, error cases, rate limit, expiry job.
13. **Guided tour, About panel, share image from an Edge Function (Q4).**
14. **Full pass against the requirements table.** Every ID checked on the deployed site in three browsers and at phone width.
15. **Final production deploy, then submit.** No deploy after submission.

Step 5 is the one to protect: if `ask` returns a correct, cited page from the command line, everything after it is presentation.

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

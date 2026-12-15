# Rabbit Hole U

A year in review built as a small 3D university campus. Everything I shipped, read, watched and listened to in 2026 lives in six buildings, plus a seventh small building, the bookstore, for merch. A campus radio station (WRHU) answers questions about the year by text or by voice. The shareable artifact is a transcript. The mascot is Tabs, a cream rabbit in a teal sweater.

**Live:** https://rabbit-hole-u.netlify.app

Built for Netlify Unwrapped, Week 2 (year in review). Solo entry.

> Campus layout inspired by Howard University, my alma mater. Not affiliated with or endorsed by the university.

## What it does

- **The campus.** Orbit it, walk it with Tabs, or stand on the quad in first person. Each building holds one kind of thing: repos and hackathon entries, videos, books, radio shows and more. Header counters show how much is in each.
- **The radio station.** Ask a question about the year, by text or by voice. The answer is a generated page, and every fact on it cites an item the station pulled from the database. A page that cites anything else is rejected before you see it.
- **The year-end countdown.** The top ten new releases of 2026 on Rhythm Lab Radio, with a recorded host voice and 30 second Apple Music previews.
- **The registrar.** A thesis committee of four AI models from four providers votes on a degree, and the registrar issues a transcript you can share.
- **Enroll.** Give a GitHub username and get your own campus built from your 2026 activity. Visitor campuses expire.
- **The bookstore.** Merch designs. There is no checkout: Buy buttons link out to a Printful Quick Store.

## How it uses Netlify

| Primitive | Use here |
| --- | --- |
| AI Gateway | Every model call except live voice. Claude writes the answer pages. Gemini tags and reranks results. The committee seats are Anthropic (chair), OpenAI (craft), Gemini (curiosity) and DeepSeek through OpenRouter (outside examiner). |
| Netlify Database | All retrieval and all data. Postgres full-text search (tsvector with a GIN index) over about 4,000 items, plus the generated pages, the request log and the visitor campuses. Schema and data ship as SQL migrations applied at deploy. |
| Functions | `ask`, `campus`, `enroll`, `enroll-background`, `expire-visitors`, `page`, `music-token`, `voice-token`. |
| Edge Functions | The share page for `/t/*` (so a transcript link unfurls with its degree title) and the social card image. |

Live voice uses OpenAI Realtime over WebRTC, which does not go through the Gateway. `voice-token` mints a short-lived token so the key never reaches the browser. pgvector is enabled in the database but unused: the Gateway served no embeddings, so retrieval is full-text.

## Tech stack

Vite, React 19, TypeScript, Tailwind v4, HeroUI. Three.js through React Three Fiber and drei. OpenUI (`@openuidev/react-lang`) renders the generated pages. MusicKit on the Web for previews. Vitest, PGlite and Playwright for tests. Python scripts in `ingest/` pull the source data locally. 3D models came from Meshy and were compressed with glTF Transform.

## Run it

```bash
npm ci
cp .env.example .env     # fill in the keys you have; see below
npx netlify-cli dev      # the site plus its functions, with a local database
```

```bash
npm run typecheck
npm test                 # unit and integration tests (PGlite, no network)
npm run build
npm run e2e              # Playwright, needs a running dev server
```

CI runs typecheck, tests and build on every push and pull request.

**A fresh clone shows an empty campus.** The schema migrations are here, but the data migrations that hold my personal 2026 history are not, on purpose. You can still enroll a GitHub username and see a campus built from public activity, which needs `GITHUB_TOKEN` and the Netlify Gateway.

### Environment variables

Names only; never commit values. Gateway keys, base URLs and the database connection are injected by Netlify. Do not set `OPENAI_API_KEY`: it would route OpenAI calls around the Gateway.

| Variable | Used for | Where |
| --- | --- | --- |
| `OPENAI_REALTIME_KEY` | Live voice | Netlify and local |
| `GITHUB_TOKEN` | Enrolling visitors (public GitHub activity) | Netlify and local |
| `APPLE_MUSIC_KEY_ID`, `APPLE_TEAM_ID`, `APPLE_MUSIC_PRIVATE_KEY` | MusicKit developer token for previews | Netlify and local |
| `YOUTUBE_API_KEY`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Ingest scripts only | Local |

## Layout

```
src/scene/         campus, buildings, camera, students, Tabs
src/panels/        building panels
src/openui/        component library and renderer for generated pages
src/station/       request box, voice session, countdown player
netlify/functions/ ask, campus, enroll, page, voice-token, music-token
netlify/database/migrations/
ingest/            local Python and TypeScript scripts, one per source
assets/            concept images, GLB files, compression script
docs/              design, UX pass, decision log, learning log
```

## Decisions and lessons

Decisions that a reasonable person could have made differently are written down in [`docs/decisions/`](docs/decisions/), and the running retro is in [`docs/LEARNING-LOG.md`](docs/LEARNING-LOG.md). The design and requirements are in [`docs/superpowers/specs/`](docs/superpowers/specs/2026-12-12-rabbit-hole-u-design.md).

## Known limits

- The first time a new question is asked it takes roughly 8 to 17 seconds (several model calls in a row). Asking it again is instant, because the page is stored.
- The cost shown for each answer comes from a price table kept in the code, not from billing data.
- Voice, MusicKit previews and the embeds were checked in tests and over HTTP, not on every real device.

## License

No open-source license is attached. All rights reserved.

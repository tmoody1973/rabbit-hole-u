# Rabbit Hole U

A year in review built as a small 3D university campus. Everything Tarik Moody shipped, read, watched and listened to in 2026 lives in six buildings, with a seventh small building, the bookstore, for merch; the campus radio station (WRHU) answers questions about the year by text or voice; the shareable artifact is a transcript. Mascot: Tabs, a cream rabbit in a teal sweater who walks the campus.

Netlify Unwrapped hackathon, Week 2 (work tools or year in review). Submissions close Monday, Dec 14, 2026 at 11:59pm PT. Solo entry. Judged on creativity, use of the featured primitives (AI Gateway, Netlify Database) and polish.

## Source of truth

- Design and PRD: `docs/superpowers/specs/2026-12-12-rabbit-hole-u-design.md`. Requirement IDs (C, B, R, S, M, X, K, E, I, Q, N) are defined there.
- UX addendum: `docs/ux-pass.md` (U1–U10, approved). Boards 16–20 in `docs/mockups/screens/UX*.png`.
- Art target for the 3D campus: `docs/mockups/campus-target.png` (layout, style, lighting mood; the browser version trades some lighting detail for speed).
- Screens: `docs/mockups/` (PNG per screen, plus the mockup source).
- Merch designs and products: `docs/merch-designs.md`. The seal: `assets/concepts/seal.png`.
- 3D asset prompts: `docs/meshy-prompts.md`. Approved concept images: `assets/concepts/`.
- Open decisions: `docs/open-questions.md`. Pre-build test results: `docs/test-results.md`.

If the code and the design disagree, the design wins unless Tarik has said otherwise in the session.

## Process

Use the Superpowers skills (obra/superpowers). The design doc is the approved spec, so start at `superpowers:writing-plans`, not brainstorming. Then `subagent-driven-development`, with `test-driven-development`, `systematic-debugging`, `verification-before-completion` and `requesting-code-review` as each applies. The full sequence is in `KICKOFF.md`.

## Rules

- All model calls go through Netlify AI Gateway. All retrieval runs in Netlify Database.
- Never set `OPENAI_API_KEY` by hand. Voice uses `OPENAI_REALTIME_KEY`.
- Secrets never enter the repository.
- Meshy is the only 3D generator. No Tripo, Gemini or ElevenLabs skills. No `/paprika3d:paprika-make`. No `threejs-game-director`.
- Meshy credits: Tarik approves each concept image before it is converted to 3D; ask before a third generation of the same model.
- The bookstore has no checkout, payment or Printful API code. Buy buttons link out to the Printful Quick Store.
- Original art only. Campus layout is inspired by Howard University: no logo, seal, building names or map artwork. Keep the About line from the design.
- Every fact shown on a generated page carries an `itemId` that came from retrieval; pages citing anything else are rejected.
- Look up OpenUI, React Three Fiber, drei, MusicKit and OpenAI Realtime in Context7 before writing against them.
- After every scene change: paprika3d screenshot, then perf check against the budget in the design.
- Full scope. Do not cut features or label work "if time" or "stretch" because of a time estimate. A failed pre-build test means taking the named fallback, not dropping the feature.
- No production deploy after submission.

## Stack

Vite, React, TypeScript. Three.js through React Three Fiber and drei. HeroUI Pro for panels. OpenUI (`@openuidev/react-lang`) for generated pages. Netlify Functions, AI Gateway, Netlify Database with Drizzle migrations. OpenAI Realtime over WebRTC for voice. MusicKit on the Web for previews. Python ingest scripts run locally. Assets from Meshy, compressed with glTF Transform.

## Layout

```
src/scene/         campus, buildings, camera, students, Tabs
src/panels/        building panels (HeroUI)
src/openui/        component library and renderer
src/station/       request box, voice session, countdown player
netlify/functions/ ask, enroll, page, campus, voice-token, music-token
netlify/database/migrations/
ingest/            local Python scripts, one per source
assets/            concept images, GLB files, compression script
docs/              design, mockups, prompts, test results
```

## Look

Palette: paper #FBF7EF, ink #1F2A2E, brick #B9583F, slate #3F4F57, teal #2F7F86, violet #6B5BB5, red #D9452B, green #2E6B4F, gold #E0A12B. Fonts: Space Grotesk for headings, Inter for body. Red-brick Georgian buildings with cream trim and slate roofs, toy-diorama proportions.

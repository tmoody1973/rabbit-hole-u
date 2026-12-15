# Pre-build test results

Fill in before any product code. The tests and their fallbacks are defined in the design doc under "Tests to run before building".

| # | Test | Date | Result (pass / fail) | Path chosen | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | AI Gateway chat call from a function on a deployed site | 2026-12-14 | Pass | Gateway is the model path for everything | rabbit-hole-u.netlify.app/api/spike/gateway: ANTHROPIC_BASE_URL and OPENAI_BASE_URL injected; `claude-sonnet-5-5` via `new Anthropic()` replied "gateway ok" in 618 ms. Activated after one empty production deploy. |
| 2 | Streamed response through the gateway | 2026-12-14 | Pass | Pages can draw progressively | `anthropic.messages.stream` with `claude-sonnet-5-5` inside the deployed function: 10 text deltas, first at 406 ms, last at 704 ms. Streaming from the function on to the browser not yet tested. |
| 3 | Embeddings through the gateway's base URL | 2026-12-14 | Fail | Named fallback: Postgres full-text search for recall, then the model reranks the top 40; course clustering uses model-assigned topic tags, not vectors | `openai.embeddings.create({model:"text-embedding-3-small"})` through the gateway returned 404. The live providers endpoint lists no embedding models for any provider. |
| 4 | `create extension if not exists vector` in a migration | 2026-12-14 | Pass | Netlify Database works from functions in production; pgvector 0.8.7 and HNSW are available, but stay unused because test 3 failed (no gateway embeddings). Retrieval uses full-text search (GIN index) plus model rerank. | Migration `20261214160643_enable-vector-extension` (permanent, creates no tables) applied on a production deploy. `/api/spike/db` returned: vector 0.8.7; cosine distance 0.0061; `websearch_to_tsquery('podcasts about jazz')` hit with rank 0.097; access methods gin and hnsw present. CLI draft deploys got no database connection ("environment has not been configured") on two tries, so test against production or Git deploy previews, not CLI drafts. |
| 5 | Two OpenUI components, page generated through the gateway, rendered | 2026-12-14 | Pass | OpenUI is the page path: library spec → `generateSystemPrompt` (full prompt, no `cloud`) → Claude via Netlify AI Gateway → server citation check → `<Renderer>`. OpenUI's own gateway is not used. | @openuidev/react-lang and lang-core 1.3.0 (Context7 /thesysdev/openui 1.3.0). Library: Page root, Stat, FactCard; spec from `npx @openuidev/cli generate --spec`. `claude-sonnet-5-5` returned valid OpenUI Lang in 2.5 s (2,759-char prompt); 7 citations, all 4 itemIds from the retrieved set, 0 invented. Rendered at rabbit-hole-u.netlify.app (ego-browser snapshot: title, 3 Stat, 4 FactCard with sources). Note: Netlify auto-detects Vite, so CLI deploys of prebuilt output need `--no-build` until the real app has a build. |
| 6 | Mint a Realtime client secret in a function and hold a ten-second voice exchange with one tool call | 2026-12-14 | Pass | Live voice: OpenAI Realtime over WebRTC with a 2-minute client secret minted by a function from `OPENAI_REALTIME_KEY` (Netlify secret env var). Every lookup the voice model makes is a function call through AI Gateway with a receipt (N5). | Model `gpt-realtime-2.1`, transcription `gpt-4o-mini-transcribe`. Tarik's run in Chrome: spoken question → `ask_registrar` tool call → `/api/spike/ask` via gateway (claude-sonnet-5-5, 249+34 tokens, 772 ms, cites itm_spike_hk1) → spoken answer "Tarik entered 5 hackathons in 2026." Transcription heard "Tariq"; the tool call corrected it. Build note: give transcription a prompt with names (Tarik, WRHU, Rabbit Hole U). |
| 7 | YouTube transcript locally, and one Apple Music Replay summary | 2026-12-14 | YouTube half: Pass. Apple half: previews Pass, Replay Fail (fallback taken) | Playlists PLWUk6JG8Ix7E ("AI/Coding Tutorials", public, 41 videos, all added Oct–Dec 2026) and PLbR5w7sygwBY ("recipes", public, 138 videos, all added Jul–Dec 2026) via YouTube Data API. Transcripts fetched locally with youtube-transcript-api 1.2.6: 747ZnEtsRbg 570 timestamped segments / 4,042 words / 20 min; PvOUNDgbACk 224 segments / 1,548 words / 7.4 min; both auto-generated English. Playlist 'date added' is the item's publishedAt. | Apple: developer token (key Z5VG472T2J) now returns 200 on catalog search. MusicKit sign-in worked. Replay's latest year for the account is 2022 and `filter[year]=2026` returns 400; library songs 0, heavy rotation empty, recent tracks 30. Path taken: Spotify for listening data, Apple Music for 30-second previews; music purchases (939 in 2026) read from the work account's purchase history page; Rhythm Lab airplay from Tarik's CSV (637 tracks). |
| 8 | One Meshy building from a concept image, compressed, loaded in a bare scene | 2026-12-14 | Pass | Image-to-3D pipeline confirmed for all buildings: meshy-t3-preview (triangle, 8,000 target) + meshy-n1 texture, then glTF Transform meshopt + WebP 1024 | `assets/concepts/library.png` → task 01a2753d-f7d0-72f9-8dc7-cfd620251828. 6,911 triangles, 1 material, 3.71 MB raw → 146 KB. paprika3d model_audit: site passes. Loaded in `spikes/bare/` with GLTFLoader + MeshoptDecoder; screenshot `spikes/out/test8-bare-scene.png` matches the concept (brick, cream trim, slate roof, teal spire, two-hand clock). Notes: one small z-fighting patch on the portico roof; scene needs tone mapping (renderer polish, not asset). |
| 9 | Product Hunt own voted posts with a personal token | 2026-12-14 | Fail (no token obtainable) | Named fallback: library ships with GitHub stars only. Tarik chose this on 2026-12-14. | The API dashboard (www.producthunt.com/v2/oauth/applications) redirects to the home page even when signed in, so no Developer Token and no app for the user OAuth flow. A client-only token is public-scope only and cannot read user-level content (per api.producthunt.com/v2/docs). The Product Hunt MCP has no upvotes tool (checked its full tool list). |
| 10 | YouTube embed with a start time; one with embedding disabled | 2026-12-14 | Pass (with caveat) | Official IFrame Player API with `start`; on `onError` 101/150 show "Watch on YouTube" link; also show the link if player is still unstarted (state -1) a few seconds after ready | Start: dQw4w9WgXcQ at start=90 read 95.7 s after 6 s. Caveat: aqz-KE-bpKQ and kJQP7kiw5Fk stalled at 90 in headless Chrome (play fine from 0); not checked in a real browser. Disabled: 6L0rgWISFcE, 6X2Nwgv9jJ4, bscki_jMkq8, CGUsehvNLtI all fired onError 150. oEmbed returns 401 for blocked videos, so ingest can flag them ahead of time. Signed-out Playwright, localhost origin. |
| 11 | Spotify episode embed in a private window | 2026-12-14 | Limited preview | Card wording: "Preview, open in Spotify for the rest" | open.spotify.com/embed/episode/7Cc2IgwpnRm2OS32OWIPqX, signed-out context. "Preview" badge shown, no full duration; playback stopped on its own at about 72 to 80 s; "Get Spotify" banner at about 50 s. Headless, so judged from the UI, not audio. |

## Meshy credit ledger

| Date | Item | Task | Credits | Balance after |
| --- | --- | --- | --- | --- |
| 2026-12-14 | Starting balance (Pro plan) | | | 424 |
| 2026-12-14 | Library, image-to-3D (t3-preview + n1 texture), test 8 | 01a2753d-f7d0-72f9-8dc7-cfd620251828 | 20 | 404 |
| 2026-12-14 | Tabs, image-to-3D (t2.5, 4,000 target, T-pose, n1 texture) | 01a27541-d93b-71fd-8b95-f621e35a54ca | 15 | 389 |
| 2026-12-14 | Tabs rig check (biped, riggable) | 01a27544-0e85-735c-b363-1d547142d40a | 1 | 388 |
| 2026-12-14 | Tabs auto-rig (includes free walk and run clips) | 01a27544-426c-7696-83bd-c7d2eedf5f67 | 5 | 383 |
| 2026-12-14 | Tabs idle (action 0) | 01a27544-86df-7381-b6d2-8374f50a0501 | 3 | 380 |
| 2026-12-14 | Tabs wave, Wave One Hand (action 290) | 01a27544-8fe7-734c-b714-d7a1eb7a0180 | 3 | 377 |

Prices from get_balance: t3-preview geometry 10 + n1 texture 10 = 20 per building; t2.5 character 5 + 10 texture = 15; rig 5; each animation 3.

Tabs notes (2026-12-14): generated in T-pose, not the A-pose in meshy-prompts.md, because Meshy's rigger expects T-pose. The crewneck print is not in the Meshy texture: `spikes/tabs/index.html` bakes `assets/merch/crewneck-ink` into the base color map in UV space at load, so it follows skinning and can be swapped for "Try it on Tabs". Verified in idle, wave and walk (`spikes/out/tabs-*.png`).

## Extra check: Thesis Committee providers (N6), 2026-12-14

`spikes/functions/committee-spike.mjs` at `/api/spike/committee`, one call per seat, all through AI Gateway with no keys in code. Gateway env had Gemini and OpenRouter base URLs set.

| Seat | Model | SDK | Result | Time |
| --- | --- | --- | --- | --- |
| Chair | claude-sonnet-5-5 | @anthropic-ai/sdk | Pass, report + vote | 2.0 s |
| Craft | gpt-6.1-sol | openai | Pass, cum laude | 7.1 s |
| Curiosity | gemini-3.8-flash | @google/genai 3.9.0 | Pass, summa (682 thinking tokens) | 7.1 s |
| Outside examiner | deepseek/deepseek-v4-flash | @openrouter/sdk 1.5.221 | Pass, cum laude; usage includes `cost` | 1.2 s |
| Outside examiner (alt) | deepseek/deepseek-v4-flash | openai | Pass, but 676 reasoning tokens | 9.3 s |

Path chosen: four providers. Outside examiner uses `@openrouter/sdk`. Seats run in parallel, so the committee takes about as long as the slowest seat (about 7 s). Gemini seat should cap thinking to cut time and cost.

## Test 12: Audible 2026 library (added 2026-12-14)

| Result | Path taken | Detail |
| --- | --- | --- |
| Pass | audible-cli 0.3.2, Tarik's own `audible quickstart` login; raw files in `ingest/out/` (gitignored) | Whole library 130 titles. 5 added in 2026 (Bulletproof Problem Solving, Flourish, Project Hail Mary, AI For Good, We Were Here), 2,730 min total. Fields: asin, title, subtitle, authors, narrators, genres, runtime_length_min, date_added, purchase_date, release_date, percent_complete, is_finished, rating, num_ratings, cover_url. No `is_ayce` field in this export. Listening stats endpoint (`1.0/stats/aggregates`) works: 23.5 hours listened in 2026, by month (May 10.1, Jul 6.4, Aug 5.4, Dec 1.4, Jun 0.2, Mar 0.0). Per-book last-played dates (`1.0/lastpositions`) return 403, so "which older books were listened to in 2026" is not available. |

## Rhythm Lab full playlists (2026-12-14)

Tarik supplied `rhythm_lab_2026_playlists.json` / `.csv` and `stats.json` (copied to `ingest/out/`, gitignored). Recomputed from the CSV: 39 shows, 1,101 plays, 1,034 distinct `track_id`s, 638 new to the show. The Wrapped page says 1,038 distinct tracks (likely counted by artist + title, not track id). `stats.json` is older (38 shows, 1,069 plays): it predates the Dec 4 show, so the app computes from the playlists, not `stats.json`. Each show's `drive_url` Google Doc returns 401 signed out; those links are never stored or shown.

| Date | Item | Task | Credits | Balance after |
| --- | --- | --- | --- | --- |
| 2026-12-14 | Concept redraws from campus-target crops (nano-banana image-to-image, 3 each): workshop, station, registrar, trophy case, lecture hall | 01a275fc-c910…, -d6f4…, -e85a…, -f6d0…, 01a275fd-03f0… | 15 | 362 |
| 2026-12-14 | Image to 3D (t3-preview, 8,000 tri, n1 texture, 20 each): workshop, station, registrar, trophy case, lecture hall | 01a27600-5b79…, -629b…, -69f9…, -705e…, -758a… | 100 | 262 |
| 2026-12-14 | Workshop retry 1 of 2, same input (sawtooth roof read as broken) | 01a27603-e97c… | 20 | 242 |

Accept check, 2026-12-14 (front and back views side by side with the library, `docs/mockups/meshy-review-buildings.png`): station, registrar, trophy case and lecture hall pass (one mesh each, 7,352–9,436 triangles; trophy case gets decimated to about 8,000 at compression). Workshop fails twice: the sawtooth roof comes out as open frames. Third try waits on Tarik. Colour weight: the new four read browner than the library's red walls and navy roof.
| 2026-12-14 | Workshop concept redraw with plain pitched roof + skylights (nano-banana) | 01a27605-e0fd… | 3 | 239 |
| 2026-12-14 | Workshop try 3 from solid-roof concept (passes accept check: one mesh, 8,403 tri, solid roof both sides) | 01a27607-f44b… | 20 | 219 |
| 2026-12-14 | Concepts styled from workshop-v2 (nano-banana, 3 each): bookstore, student (T-pose), cap, tote, mortarboard | 01a2760c-bd9f…, -d21b…, -dd37…, -e934…, -f6fb… | 15 | 204 |
| 2026-12-14 | Image to 3D: bookstore (8,000 cap), cap, tote, mortarboard (1,500 cap), 20 each | 01a27612-1d68…, -291a…, -2f32…, -338c… | 80 | — |
| 2026-12-14 | Student, t2.5 T-pose 4,000 tri + n1 texture | 01a27612-2212… | 15 | — |
| 2026-12-14 | Student rig check, rig (Mixamo skeleton, walk included), Agree Gesture as the nod (action 25) | 01a27614-08d4…, -2f05…, -7259… | 9 | 100 |

Accept check, 2026-12-14: bookstore (7,581 tri), student (4,166), cap (1,603), tote (1,904), mortarboard (1,704) all one mesh and read correctly; props trimmed to ~1,500 at compression; bookstore bottom face z-fights at y=0 (fix at compression). Radio tower and the six small props are built in code (Tarik, 13:33). Meshy work for Task 15 is complete; 100 credits left.
| 2026-12-14 | Lecture hall second image-to-3D (t3-preview, 8,000 tri, n1 texture), same approved concept; first try had melted portico and speckled trim | 01a27689-8297… | 20 | 80 |

## M4 Spotify embedded player, signed out (Task 25, 2026-12-14)

Tried in headless Chrome with no Spotify login (the paprika3d harness), against the real station data: pressing "Play on Spotify" on a saved episode loaded `https://open.spotify.com/embed/episode/<id>` in a 152 px iframe, and the station episode in the mini-player went to "Paused while something else plays". What the embed drew and what a signed-out visitor hears are NOT recorded: the iframe stayed blank in headless Chrome and there is no audio output in that harness. Spotify's embed normally plays a 30-second preview to signed-out listeners; that needs a check in a real browser, signed out, before M4 counts as verified.

## M26 / S8: crate preview coverage (Task 26)

- Stored Apple previews (derived `music_matches.jsonl`): 929 of 1,038 crate tracks = 89.5%, just under the 90% target. Hosts are `audio-ssl.itunes.apple.com`.
- The other 109 tracks render a "Find on Apple Music" search link, not a player (resolvePreview degrades: stored URL, then MusicKit lookup, then search link).
- The music-token function returned a JWT-shaped token locally with the real env loaded (pass/fail only, no values printed). A live MusicKit catalog lookup in a browser was NOT run, so the share the lookup could recover is unmeasured.
- Record wall: Apple Replay returned HTTP 400, so it uses Spotify long-term top tracks; previews come from a lookup on press or a search link.

### Batch E follow-ups (audio lane)

- S8 stays at 89.5% stored (929 of 1,038). The crate now offers a MusicKit lookup on the other 109 tracks (press "Find a preview"), so the chain can raise coverage, but that lookup has NOT been run live in a browser (no deploy preview yet), so the real lift is unmeasured. The music-token function was exercised locally with the real env (JWT-shaped token, pass only).
- U9 starters: both returned results on the real ingest output via the repo's own retrieval over PGlite (`tests/starters-real.test.ts`, run with `RABBIT_NORM=<main checkout>/ingest/out/norm`; skipped when absent). "What did I learn about voice agents?" gave 40 passages from 21 items; "What shipped in October?" has a source cue (github_repo) and month 10 and gave 6 items. Rules-only classification, the worst case. The live `/api/ask` with the model on the deployed database was not run.
- UNCHECKED (M4): what a signed-out visitor hears from the Spotify embed. It can only be checked in a real, headed browser at the deploy preview.
- UNCHECKED: Mixcloud widget (M3 for Rhythm Lab Radio) in a real browser; the embed address was built from Mixcloud's documented widget format and not opened.
- UNCHECKED: station panel tile layout and mini-player placement at 390, 900 and 1280 px; no screenshots were taken after the tile change.

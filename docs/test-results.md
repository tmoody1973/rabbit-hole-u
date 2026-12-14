# Pre-build test results

Fill in before any product code. The tests and their fallbacks are defined in the design doc under "Tests to run before building".

| # | Test | Date | Result (pass / fail) | Path chosen | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | AI Gateway chat call from a function on a deployed site | | | | |
| 2 | Streamed response through the gateway | | | | |
| 3 | Embeddings through the gateway's base URL | | | | |
| 4 | `create extension if not exists vector` in a migration | | | | |
| 5 | Two OpenUI components, page generated through the gateway, rendered | | | | |
| 6 | Realtime client secret minted in a function, ten-second voice exchange with one tool call | | | | |
| 7 | One YouTube transcript fetched locally; one Apple Music Replay summary | | | | |
| 8 | One Meshy building from a concept image, compressed, loaded in a bare scene | | | | |
| 9 | Product Hunt own voted posts with a personal token | 2026-12-14 | Fail (no token obtainable) | Named fallback: library ships with GitHub stars only. Tarik chose this on 2026-12-14. | The API dashboard (www.producthunt.com/v2/oauth/applications) redirects to the home page even when signed in, so no Developer Token and no app for the user OAuth flow. A client-only token is public-scope only and cannot read user-level content (per api.producthunt.com/v2/docs). The Product Hunt MCP has no upvotes tool (checked its full tool list). |
| 10 | YouTube embed with a start time; one with embedding disabled | 2026-12-14 | Pass (with caveat) | Official IFrame Player API with `start`; on `onError` 101/150 show "Watch on YouTube" link; also show the link if player is still unstarted (state -1) a few seconds after ready | Start: dQw4w9WgXcQ at start=90 read 95.7 s after 6 s. Caveat: aqz-KE-bpKQ and kJQP7kiw5Fk stalled at 90 in headless Chrome (play fine from 0); not checked in a real browser. Disabled: 6L0rgWISFcE, 6X2Nwgv9jJ4, bscki_jMkq8, CGUsehvNLtI all fired onError 150. oEmbed returns 401 for blocked videos, so ingest can flag them ahead of time. Signed-out Playwright, localhost origin. |
| 11 | Spotify episode embed in a private window | 2026-12-14 | Limited preview | Card wording: "Preview, open in Spotify for the rest" | open.spotify.com/embed/episode/7Cc2IgwpnRm2OS32OWIPqX, signed-out context. "Preview" badge shown, no full duration; playback stopped on its own at about 72 to 80 s; "Get Spotify" banner at about 50 s. Headless, so judged from the UI, not audio. |

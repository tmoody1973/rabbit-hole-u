# 007: Personal data stays out of the public repo

**Decision.** The 12 data migrations (`netlify/database/migrations/*_owner-*`) are never pushed to the public GitHub repo. The app is deployed from the local machine with the Netlify command line instead.

**Why this came up.** The repo (github.com/tmoody1973/rabbit-hole-u) is public. The data migrations are SQL files that hold the raw rows behind the year in review: 928 Apple purchases, Spotify listening, GitHub stars and repos, YouTube history. The app shows this data on purpose, but as curated pages, not as a downloadable file of everything. At stake: personal history becoming permanent public record (git keeps history even after a file is deleted).

**Options.**
1. Keep the data files out of the public repo and deploy from the local machine. Cost: a reader cannot rebuild the data from the repo alone.
2. Push everything and add an open source license. Cost: all raw personal data becomes public and permanent.
3. Push everything with no license. Same exposure as option 2, with no open source benefit.

**What we chose and why.** Option 1. Tarik chose it (2026-12-14) after Claude recommended it. The judges can read the code, use the app and see the database in a screenshot, which is what the hackathon scores.

**What we gave up.** Reproducibility: the ingest scripts are public, but the data they produced is not. The public repo cannot recreate the live database by itself.

**How we'll know if this was right.** `git ls-remote` and the GitHub web view show no `_owner-` migration folders on any public branch, and the deployed app still shows all 3,993 items.

**What actually happened.** (Tarik fills this in.)

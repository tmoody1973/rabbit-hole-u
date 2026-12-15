# 008: Apple purchase rows stay in the public campus data

**Decision.** The live data endpoint (`/api/campus?id=owner`) keeps returning the Apple Music purchase rows (title, artist, month bought, genre tags) for the owner campus.

**Why this came up.** The endpoint returns the whole year's data in one file (about 4.1 MB), so anyone can download every purchase at once instead of browsing the app. Stripping purchases out would mean reworking pages that read them (the Station, the Record Wall, the "bought and aired" pairs) a few hours before the deadline.

**Options.**
1. Leave it. Cost: a scraper can pull the full purchase list in one request.
2. Remove purchases from the public data and keep only totals and pairs. Cost: code rework and redeploy with real risk of breaking pages, and the rows still exist in the database.
3. Hide only the purchase month. Cost: little privacy gain.

**What we chose and why.** Option 1, chosen by Tarik (2026-12-14) on Claude's recommendation. The rows hold no prices, order numbers or account details, the app already shows them on purpose, and the deadline risk of option 2 was real.

**What we gave up.** One-request bulk download of the owner's purchase history.

**How we'll know if this was right.** No reaction or misuse after submission; the demo works on all Station and Record Wall pages.

**What actually happened.** (Tarik fills this in.)

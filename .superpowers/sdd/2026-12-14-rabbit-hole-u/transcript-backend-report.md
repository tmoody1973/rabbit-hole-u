# Transcript backend follow-up: response shapes

All additions are backwards compatible. `src/shared/api.ts` was not edited; the frontend should extend its types.

## GET /api/page?id=
```ts
{ id, kind, question, openui, receipts,        // unchanged
  campusId: string,                             // "owner" or the visitor campus id
  campusName: string }                          // owner: "Tarik Moody" (OWNER_NAME in netlify/functions/_lib/ctx.ts);
                                                // visitor: stored GitHub username; falls back to campusId
```
`kind` is now also "transcript".

## GET /api/campus?id=
```ts
committee: { seat, provider, model, report, vote,
             receipt?: { provider, model, tokensIn, tokensOut, costUsd } }[]   // receipt omitted when the seat has none
placements: { winner: number; finalist: number; honorable: number }            // new, top level
```
Owner seats get receipts too (owner migrations already link committee.receipt_id).
Placements count each Devpost entry once by best placement (winner > finalist > honorable), from `meta.prizes` text. Real owner data (27 entries) gives winner 3 (Design Award, Fourth Place, Blog Post Award + Top 10 Honorable Mention), finalist 0, honorable 0. Devpost exposes no separate finalist field; only prize text exists, and nothing in the owner data says "finalist".
The frontend text-match would instead count "Top 10 Honorable Mention Projects" as honorable; the backend counts that entry as a winner because it also holds a real award.

## POST /api/ask  { campusId, kind: "transcript" }
`question` optional when `kind` is "transcript"; any other `kind` is 400; scope is ignored. Same 404/409 campus checks as questions.
Response is the normal `AskResponse`: `{ pageId, openui, spoken, building: "registrar", receipts: [], fromStacks }`.
- Built once per campus, stored in `pages` (kind "transcript"), then served with `fromStacks: true`. Visitor campuses get theirs at the end of enrollment, so the first click is a cache hit.
- The page is a TranscriptPage: title = degree title (else "Official transcript"), answer = stored transcript opening (else degree citation, else a count template), blocks = one CourseCard per course that has items (itemId = the course's first item, counts by source) then one ItemCard per Devpost win (prize text as the excerpt).
- Composed from the campus's own rows with NO model call, so `receipts` is empty and no spend. It passes the same parse validation and `checkCitations` against that campus's item ids; a failure is a 502.
- Not counted by the 20/min limit (that counter is classify receipts; the transcript path never classifies). It is cheap and cached.
- Not recorded in `requests`, so it does not appear in the top-asks list.
- Shared link: `/api/page?id=<pageId>` returns it with campusId/campusName.

## Review fixes (batch review rulings)
- `/api/page`: 404 for a visitor page whose campus is deleted, expired or past `expires_at`; `campusName` is never the id.
- Transcript links pass through `fixUrls` (http/https only).
- New migration `20261215000000_transcript-integrity`: `pages.meta jsonb` and a partial unique index on `pages(campus_id) where kind='transcript'`. `issueTranscript` inserts with `on conflict do nothing` and re-selects, so concurrent first calls share one id.
- Staleness: the stored page records `{items, courses, prose}` counts (prose = degree + transcript rows) in `pages.meta`; when they differ the page is rebuilt in place (same pageId, so shared links hold) and `fromStacks` is false.
- `{kind:"transcript", question:""}` is accepted (question is ignored for this kind).
- `/api/campus`: `requests.last5` is `[]` for visitor campuses (`top` counts kept); owner unchanged. Decision: `docs/decisions/005-visitor-campus-capability-link.md`.
- `placements`: blank and non-string prizes ignored, "Honourable" recognised, unknown strings still count as winner.
- Seat `receipt.costUsd` is omitted when the stored cost is null (`costUsd?` in the shape). `toReceipt` (page receipts) is unchanged.
- Not done by ruling: host allowlist in ingest (the client `safeUrl` enforces hosts), M3, M7, M9.

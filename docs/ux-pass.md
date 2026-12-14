# Rabbit Hole U: UX pass ("the campus shows the data")

Addendum to `PRD.md` and the design doc. Put this file at `docs/ux-pass.md`.
If this file and the design doc disagree on anything outside the items below, the design doc wins.

## Paste this into Claude Code

```
Read docs/ux-pass.md, then CLAUDE.md and PRD.md again.

This is an approved addendum, not a new idea: skip brainstorming. Use
superpowers:writing-plans to turn the ten requirements (U1 to U10) into a
plan, show me the plan, and wait for my yes. Then build with
superpowers:subagent-driven-development, test-first for the data functions,
and superpowers:verification-before-completion before you call any item done.

Rules:
- Build all ten. Do not cut any or mark any "if time". Build in the order
  given in "Build order".
- Before writing code, read the current schema and ingest scripts and tell me
  which of the "Data each feature needs" rows already exist and which need a
  new query or column. Do not invent counts: every number on screen comes
  from Netlify Database.
- All overlays on the 3D scene are anchored to building world positions and
  projected to screen each frame. Nothing is positioned with fixed pixels.
- Every new control works by keyboard and by touch, with targets of at least
  44px. Honor prefers-reduced-motion: trails and lens changes appear without
  animation.
- Mockups are the reference for layout and wording, not for the art. The flat
  campus in them stands in for the 3D scene.
- Check each screen at 390px and 1280px wide before reporting it done, and
  show me a screenshot of each.
```

## The idea

Today the campus is a menu: all information sits in the side panel. After this
pass a visitor can read the year from the campus itself, then open a panel to
confirm. Five principles:

1. State is shown on the buildings, not only in panels.
2. Detail is revealed in steps: glance (badge), hover (card), click (panel).
3. One lens at a time recolors the whole campus by a single question.
4. There is always a suggested next step.
5. The radio station gives the campus a voice.

## Mockups

Canvas: https://claude.ai/artifact/SeiMnYJ7j8apsqezwP1iqZ (bottom row, "UX pass").
Export PNGs of boards 16 to 20 into `docs/mockups/` next to the first sixteen.

| Board | Shows |
| --- | --- |
| 16 Living campus | U1, U2, U3, U4, U7, U8, U9 |
| 17 Workshop: trail on the map | U5, U10 |
| 18 Course lens | U6 (course) |
| 19 Time lens | U6 (time) |
| 20 Phone: living campus | U1, U2, U4 at 390px |

## Requirements

### U1. Status strip
A bar across the top of the campus view with six stats: shipped, starred,
lectures, episodes, wins, courses. Each has its building's color dot and count.
- Selecting a stat flies the camera to that building and opens its panel.
- On phones the strip is a horizontally scrolling row at the top of the bottom sheet.
- When a lens is on, the counts change to match it (U6) and the line under the title names the lens.
- Done when: the six counts equal the counts shown in the six panel headers.

### U2. Count badges and visited marks on buildings
Each building label carries a count badge in the building's color. A building
the visitor has opened gets a check mark on its label. The Trophy case shows a
"[N] wins" marker above its roof when wins > 0.
- Badges stay readable at every zoom level in Orbit view; hide them in First person view.
- Done when: badges match U1, and a visited mark appears right after a panel is closed.

### U3. Hover card
Hovering or keyboard-focusing a building shows a small card: name, one stat
line, the latest item, and "Click to go inside". Click or Enter opens the panel.
- Touch devices skip the card: a tap opens the panel.
- Done when: the card appears within 150ms and never covers the building it describes.

### U4. Tour progress
A "Campus tour" card: "N of 6 buildings visited", six progress pips in building
colors, the next stop, and a "Walk there with Tabs" button that walks Tabs to
that building and opens it.
- Next stop is the nearest unvisited building to Tabs.
- Visited state is per visitor, kept in the browser. Wrap storage access in try/catch and fall back to in-memory state.
- When all six are visited, the card changes to "Tour complete" with a button to the transcript, and Tabs celebrates once.
- Replaces the "Take the tour" button on the home screen. The bookstore does not count toward the six.
- Done when: a fresh visitor can finish the tour using only this card.

### U5. Trails on the map
In the Workshop, selecting a project draws its "what came before it" list on
the campus: one dotted trail from each source building to the Workshop, in the
source building's color, with numbered markers in date order that match
numbered rows in the panel.
- "Walk the trail" moves Tabs along the stops in order, pausing at each while its row highlights.
- "Hide trail" clears it. Selecting another project redraws.
- Buildings not on the trail dim to about 35% opacity.
- Done when: every row in the panel has a marker on the map and the numbers agree.

### U6. Lenses
A "Lens" control with Off, Course, Time. One lens at a time.
- **Course:** pick a course. Each building glows in proportion to how many of that course's items it holds; buildings with none dim. A card lists the per-building counts as bars. Badges and the status strip show that course's counts.
- **Time:** a month scrubber, January to December, with "Play the year". The campus shows cumulative state at the end of the chosen month: each building scales with its share of its year-end total, a building with nothing yet is ghosted with "Opens in [month]", and a bar under each label shows the fraction arrived. The status strip shows cumulative counts.
- Play advances one month about every 1.5 seconds and stops at December.
- Done when: December in the Time lens equals the no-lens campus, and the Course lens bars sum to the course's total items.

### U7. Building growth
With no lens on, each building's size reflects its year-end volume: extra floors
or wings in steps, not continuous scaling. Use three size steps per building,
chosen from the count's rank among the six. The Time lens reuses the same steps.
- Done when: the building with the most items is visibly the largest, and no growth step clips a path or another building.

### U8. WRHU campus PA
Short one-line announcements drawn from the data, shown as a dismissible toast
when a visitor enters a building or changes lens ("The Library reports [N]
repos starred in [month] alone.").
- Lines are written at ingest time through Netlify AI Gateway from real counts and stored in the database, three to five per building. No generation at view time.
- At most one toast on screen, never more than one every 20 seconds, never covering the Ask bar. Announced politely to screen readers.
- Done when: every number in a PA line can be traced to a database row.

### U9. Sample questions
A "Try asking" list of three starter questions beside the Ask bar on desktop.
Two run a typed question. One starts the countdown.
- Hidden on phones, where the bottom sheet has no room for it.
- Done when: each starter produces a non-empty answer page on the real data.

### U10. Camera framing and color fixes
- When a panel opens, pan so the selected building is centered in the part of the view the panel does not cover.
- "Episode" chips use the Station tint (#FFE2D9), not the Workshop tint. Check every panel that lists episodes.
- The three stat tiles in the Trophy case act as filters for the list below them.

## Data each feature needs

| Feature | Query |
| --- | --- |
| U1, U2 | Count per building. |
| U3 | Latest item per building: title and date. |
| U5 | Per project: its preceding items with type, source building, title, date. The Workshop panel already shows this list. |
| U6 Course | Count per course per building. |
| U6 Time, U7 | Cumulative count per building per month, and first-item month per building. |
| U8 | PA lines table: building, text, the counts each line cites. |

Precompute the U6 and U7 aggregates at ingest and load them with the campus, so
scrubbing months and switching courses needs no request.

## Colors

| Building | Solid | Tint |
| --- | --- | --- |
| Workshop | #C2552D | #F6DDD3 |
| Library | #2F7F86 | #D6ECEE |
| Lecture hall | #6B5BB5 | #E4DFF6 |
| Trophy case | #E0A12B | #FFF3CF |
| Station | #D9452B | #FFE2D9 |
| Registrar | #2E6B4F | #DDEFE4 |

Lens glow: #FFD84D. Ink #1F2A2E, paper #FBF7EF. White text on red buttons uses #CF3F26 for contrast.

## Build order

1. Data: the aggregate queries and their tests.
2. U1 status strip and U2 badges.
3. U10 camera framing and color fixes.
4. U3 hover card.
5. U4 tour progress.
6. U5 trails.
7. U7 building growth.
8. U6 lenses, Course then Time.
9. U8 PA lines at ingest, then the toast.
10. U9 sample questions.
11. Phone pass at 390px across all of it.

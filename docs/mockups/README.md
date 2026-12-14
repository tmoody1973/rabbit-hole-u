# Mockups

Sixteen screens. They show layout, copy, hierarchy and palette. The 3D campus in them is a flat 2D stand-in: build the real scene from the design doc and the Meshy assets, not from these drawings.

Live canvas (Tarik's account): https://claude.ai/artifact/SeiMnYJ7j8apsqezwP1iqZ

## screens/

One PNG per screen, captured at a 1200 x 800 window, so each shows the top-left part of a 1440 x 900 board with a viewer toolbar above it. Ignore the toolbar. For exact sizes, spacing and the parts cut off, read the matching file in `source/`.

| File | Screen | Board size |
| --- | --- | --- |
| Main.png | 01 Campus home, view switcher (Orbit, Walk with Tabs, First person) | 1440 x 900 |
| Workshop.png | 02 Workshop (projects shipped) | 1440 x 900 |
| Library.png | 03 Library (GitHub stars, Product Hunt upvotes) | 1440 x 900 |
| LectureHall.png | 04 Lecture hall (YouTube, embedded player) | 1440 x 900 |
| TrophyCase.png | 05 Trophy case (hackathons) | 1440 x 900 |
| Registrar.png | 06 Registrar (courses) | 1440 x 900 |
| Transcript.png | 07 Transcript, the shared link | 1440 x 1180 |
| Station.png | 08 Radio station | 1440 x 900 |
| Countdown.png | 09 Countdown playing | 1440 x 900 |
| Answer.png | 10 Typed question, generated page | 1440 x 900 |
| OnAir.png | 11 On air (voice) | 1440 x 900 |
| Enroll.png | 12 Visitor enrollment | 1440 x 900 |
| Visitor.png | 13 Visitor campus (lecture hall and trophy case dimmed) | 1440 x 900 |
| Phone.png | 14 Phone, campus home | 390 x 844 |
| PhoneLecture.png | 15 Phone, lecture hall with video and podcast mini-player | 390 x 844 |
| Tabs.png | 16 Tabs mascot reference board | 820 x 900 |

## source/

The mockup source: one `.dc.html` file per screen, `Campus.dc.html` (the shared campus drawing) and `canvas.json` (board positions and sizes). These are Claude design-canvas components, not standalone pages; they will not open correctly in a browser. Read them as reference for markup, text, colours and measurements. Do not copy them into `src/`.

`Tabs.dc.html` points at an uploaded image that is not in this folder; the same image is `assets/concepts/tabs-mascot.png`.

Text in square brackets, such as `[N]` or `[Course title]`, is a placeholder for real data.

## Added 2026-12-14

- `campus-target.png`: the art target for the 3D campus (layout, building style, warm afternoon light). Each building's Meshy concept image starts from a crop of it.
- `screens/UX16-LivingCampus.png` to `screens/UX20-PhoneLivingCampus.png`: the UX pass boards (requirements U1–U10 in `docs/ux-pass.md`), exported from the "Rabbit Hole U mockups" canvas bundle.

# 004 — Build the radio tower and small props in code, not with Meshy

**Decision** — The radio tower and the six small props (tree, bench, lamp post, signpost, bike rack, hedge) are built in code. Meshy, the AI tool that turns a picture into a 3D model, makes only the buildings, the student and the three merch items.

**Why this came up** — Meshy charges credits per model. After the six campus buildings, 219 credits were left, and the plan's remaining list needed about 276. The workshop had also shown a weakness: Meshy twice turned its thin sawtooth roof into broken, see-through frames. A steel lattice radio tower is the same kind of thin, open shape. Getting this wrong meant either running out of credits halfway through the campus, or paying for models that come back broken.

**Options**
- **Tower and props in code.** About 118 credits of Meshy work remain, leaving roughly 100 for retries. The cost is that code-built props are simpler shapes and need careful colour matching to sit beside the Meshy buildings.
- **Props in code, tower still in Meshy.** About 141 credits, leaving 78. The cost is a real chance of a mangled lattice, and a retry would eat most of the margin.
- **Buy more Meshy credits.** Everything is built the way the plan first said. The cost is real money on the Meshy account, plus the same tower risk.

**What we chose and why** — Tower and props in code. Tarik made the call on Claude's recommendation. Small props are simple shapes that code builds well. The campus shows many trees and benches, and code-built copies can share one shape, so they render cheaply (instancing). The thin tower avoids the exact failure seen on the workshop.

**What we gave up** — The props won't have Meshy's hand-painted clay texture. They will look a little plainer than the buildings unless the materials are tuned to match.

**How we'll know if this was right** — In the first full campus screenshot, set beside `docs/mockups/campus-target.png`, the props and tower read as part of the same toy diorama as the buildings. The scene also stays inside the performance budget in the design.

**What actually happened** —

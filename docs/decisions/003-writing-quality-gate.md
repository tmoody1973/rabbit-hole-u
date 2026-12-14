# 003: Check every generated text with a writing-quality scorer

**Date:** 2026-12-14

## Decision

Every piece of prose the app generates and stores (campus PA lines, countdown script, Thesis Committee reports, degree citation, transcript text, course blurbs) must pass sloplint before it is saved: a score of 25 or lower and no long dashes. This is requirement Q5. The Library's AI stars are also split into specific sub-shelves (an extension of B2).

## Why this came up

Tarik pointed to his earlier project, github-stars, which already solved two problems this one will hit. Its index found 560 of 992 stars were "AI & LLMs", so a plain topic shelving would leave one huge shelf and many near-empty ones. And its daily posts are checked by sloplint, a scorer that flags 41 patterns that make text read as machine-written. Rabbit Hole U generates a lot of shareable text, and polish is a judging category.

## Options

- **Prompt rules only.** Cheapest. Cost: nothing catches the times the model ignores them.
- **Prompt rules plus the sloplint gate** (chosen). Cost: a second model call when a text fails, and copying in a small third-party scorer.
- **Tarik reviews every generated text by hand.** Safest. Cost: impossible for visitor campuses, which are generated live.

## What we chose and why

Prompt rules plus the gate. Proposed by Claude, approved by Tarik. The scorer has no dependencies and an MIT license, so a copy with its license file can live in the repo. Only the scorer is copied; github-stars' own code is not, because the hackathon requires an app built on or after Dec 1.

## What we gave up

A failing text falls back to a plain template, which reads flatter than a good generated line. The scorer catches patterns, not meaning: a text can pass and still be dull or wrong (citation checks cover "wrong").

## How we'll know if this was right

- Every stored prose row has a score of 25 or lower.
- Fewer than one in ten texts needs the rewrite.
- No shelf in the Library holds more than a quarter of the stars.

## What actually happened


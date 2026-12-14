# Rabbit Hole U: Claude Code handoff package

Everything Claude Code needs to build the Netlify Unwrapped Week 2 entry. Deadline: Monday, Dec 14, 2026, 11:59pm PT.

## How to use it

1. Create the new repo and copy the contents of this folder into its root.
2. Follow `docs/setup.md`: Superpowers, Netlify skills and MCP, paprika3d, Meshy MCP, two Three.js skills, Context7.
3. Copy `.env.example` to `.env` and fill in the keys you have.
4. Open Claude Code in the repo and paste the prompt from `KICKOFF.md`.

Claude Code will confirm the installs, ask the open questions, run the eleven pre-build tests, then write the plan with Superpowers and wait for your yes.

## What is here

| Path | What it is |
| --- | --- |
| `KICKOFF.md` | The prompt to paste. Sets the Superpowers workflow and the hard rules. |
| `CLAUDE.md` | Standing project rules Claude Code loads every session. |
| `docs/superpowers/specs/2026-12-12-rabbit-hole-u-design.md` | The full design doc and PRD, exported from the Claude doc on Dec 12. |
| `docs/setup.md` | Install commands and environment variables. |
| `docs/meshy-prompts.md` | Meshy prompt guide: buildings, props, students, Tabs, voxel variant, accept checklist. |
| `docs/merch-designs.md` | ChatGPT prompts for the five merch designs, the product list and the Printful steps. |
| `docs/open-questions.md` | Decisions made and questions still open. |
| `docs/test-results.md` | Blank table for the eleven pre-build tests. |
| `docs/mockups/` | A PNG of each of the 16 screens, plus the mockup source. |
| `assets/concepts/` | Approved concept images: Tabs, the library and the seal. |
| `assets/merch/` | Finished merch artwork: the varsity crewneck in ink and teal, as SVG and print-size PNG. |
| `.env.example`, `.gitignore` | Key names; ignore rules that keep secrets out of git. |

## Not included

- The Howard University campus map PDF. The layout was adapted from it, but the design rules out using the map artwork, so it stays out of the repo.
- Any keys or tokens.

## Live copies

- Design doc: https://claude.ai/artifact/6HexigdFPpz37FMFUBWuUD
- Mockup canvas: https://claude.ai/artifact/SeiMnYJ7j8apsqezwP1iqZ

If the design doc changes after Dec 12, export it again and replace the file in `docs/superpowers/specs/`.

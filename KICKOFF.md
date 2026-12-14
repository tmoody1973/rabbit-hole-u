# Kickoff prompt

Paste everything in the block below into Claude Code, from the root of the new repo, after the installs in `docs/setup.md` are done.

```
You are building Rabbit Hole U, my Week 2 entry for the Netlify Unwrapped hackathon.
Submissions close Monday, Dec 14, 2026 at 11:59pm PT. I am working solo.

READ FIRST, IN THIS ORDER
1. CLAUDE.md
2. docs/superpowers/specs/2026-12-12-rabbit-hole-u-design.md (the full design and PRD)
3. docs/setup.md, docs/meshy-prompts.md, docs/merch-designs.md, docs/open-questions.md
4. docs/mockups/README.md, then the PNGs in docs/mockups/screens/

HOW TO WORK: SUPERPOWERS (obra/superpowers)
Use the Superpowers skills for the whole build. Invoke each one with the Skill tool
before the work it covers, and follow it as written.

- superpowers:using-superpowers at the start of the session.
- Do NOT run superpowers:brainstorming for the product. The design doc above is the
  approved spec: I wrote it with Claude and signed off on it. Treat it as the output
  of brainstorming. If you find a gap or a contradiction in it, ask me one question
  about that point, then carry on. Use brainstorming only for a new feature I ask
  for that the design does not cover.
- superpowers:using-git-worktrees before the first product code.
- superpowers:writing-plans to turn the design's "Build sequence" (15 steps) into an
  implementation plan. Every requirement ID in the design (C, B, R, S, M, X, K, E, I, Q)
  must appear in a plan task. Show me the plan and wait for my yes.
- superpowers:subagent-driven-development to execute the plan. Use
  superpowers:dispatching-parallel-agents where tasks share no state: ingest scripts
  (one per source), Meshy asset generation, and the building panels are independent.
- superpowers:test-driven-development for everything with behaviour to test:
  functions, retrieval, clustering, citation checking, ingest parsers, rate limits.
  The 3D scene is checked with paprika3d screenshots, visual regression and perf
  numbers instead of unit tests.
- superpowers:systematic-debugging for any failure or surprise, before proposing a fix.
- superpowers:verification-before-completion before you tell me anything is done.
  "Done" means you ran it and saw it work, on the deployed site where that applies.
- superpowers:requesting-code-review after each build-sequence step, and
  superpowers:receiving-code-review on what comes back.
- superpowers:finishing-a-development-branch before the final production deploy.

HARD RULES
- All model calls go through Netlify AI Gateway. All retrieval runs in Netlify Database.
- Use the installed Netlify skills for functions, database, AI Gateway, config and deploy.
- Use Context7 for OpenUI, React Three Fiber, drei, MusicKit and OpenAI Realtime docs.
  Do not rely on memory for these APIs.
- Use paprika3d to screenshot, test and profile the scene after every scene change.
  Do not use /paprika3d:paprika-make.
- Use the Meshy MCP server for 3D assets, following docs/meshy-prompts.md. Image to 3D
  is the preferred route. Approved concept images are in assets/concepts/.
- Meshy spends my credits. Show me each new concept image and wait for my yes before
  converting it to 3D. If a model fails the accept checklist twice, ask me before
  generating it a third time. Keep a running credit count in docs/test-results.md.
- Use threejs-aaa-graphics-builder for lighting, materials and render polish, and
  threejs-debug-profiler when a performance number misses its budget. Translate their
  plain Three.js patterns into React Three Fiber.
- Do not use threejs-game-director, or any Tripo, Gemini or ElevenLabs generator skill.
  Meshy is the only 3D generator.
- The bookstore sells nothing inside the app. Buy buttons are outbound links to my
  Printful Quick Store. No checkout, payment or Printful API code. I make the merch
  designs and mockup images myself and put them in assets/merch/.
- Original art only. No copied game art, characters or logos. The campus layout is
  inspired by Howard University; do not use its logo, seal, name on buildings or map
  artwork. The About panel carries the line given in the design.
- The voice key is OPENAI_REALTIME_KEY. Never set OPENAI_API_KEY by hand: that would
  route OpenAI calls around the gateway.
- Secrets stay out of the repository. Use .env locally and Netlify env vars in production.
- Build the full scope in the design. Do not cut features, mark anything "if time" or
  "stretch", or reorder to drop work because of a time estimate. If a pre-build test
  fails, take the fallback the design names for that test.
- No production deploy after I submit.

FIRST THREE THINGS TO DO
1. Confirm the installs: list the skills and MCP servers you can see, and tell me
   which of these are missing: Superpowers, Netlify skills and MCP, paprika3d,
   Meshy MCP, Context7, threejs-aaa-graphics-builder, threejs-debug-profiler.
2. Ask me the unanswered items in docs/open-questions.md, in one message.
3. Run the eleven tests in the design's "Tests to run before building". These are
   throwaway spikes, so they need no plan. Write each result, the date and the path
   chosen to docs/test-results.md. Stop and report to me before any product code.

Then invoke superpowers:writing-plans.
```

# Claude Code setup

Run these in the new project folder before pasting the kickoff prompt. Lines starting with `/plugin` are typed inside Claude Code; the rest run in a terminal.

## 0. Superpowers (obra/superpowers)

The build process in `KICKOFF.md` depends on it. Either route works ([repo](https://github.com/obra/superpowers)).

From the official marketplace:

```
/plugin install superpowers@claude-plugins-official
```

Or from the Superpowers marketplace:

```
/plugin marketplace add obra/superpowers-marketplace
/plugin install superpowers@superpowers-marketplace
```

Restart Claude Code afterwards. The skills used here: `using-superpowers`, `using-git-worktrees`, `writing-plans`, `subagent-driven-development`, `dispatching-parallel-agents`, `test-driven-development`, `systematic-debugging`, `verification-before-completion`, `requesting-code-review`, `receiving-code-review`, `finishing-a-development-branch`. `brainstorming` is skipped for the product because the design doc is already approved.

## 1. Netlify skills and MCP server

The one-command route signs in, installs Netlify's agent skills, adds the Netlify MCP server and links the folder to a Netlify project ([setup guide](https://docs.netlify.com/build/build-with-ai/agent-setup-guides/set-up-claude-code-for-netlify/)):

```bash
npx netlify@latest init
```

To install the pieces separately:

```bash
# all Netlify skills into .claude/skills/
npx -y skills add netlify/context-and-tools --skill '*' --yes --agent claude-code

# Netlify MCP server (remote)
claude mcp add --transport http netlify https://mcp.netlify.com/mcp
```

Or as a Claude Code plugin, which bundles the skills and the MCP server ([repo](https://github.com/netlify/context-and-tools)):

```
/plugin marketplace add netlify/context-and-tools
/plugin install netlify-skills@netlify-context-and-tools
```

| Netlify skill | Used for |
| --- | --- |
| `netlify-ai-gateway` | Calling models through the gateway with the official SDKs |
| `netlify-database` | Postgres setup, Drizzle, migrations |
| `netlify-functions` | The six functions, including streaming and scheduled ones |
| `netlify-frameworks` | The Vite setup and local dev plugin |
| `netlify-config` | `netlify.toml`, environment variables, redirects for page links |
| `netlify-caching` | Caching GLB files and stored pages at the CDN |
| `netlify-deploy` | Linking the site and the production deploy |

## 2. paprika3d

Requires Google Chrome, Node 20.11 or later and Claude Code 2.1.118 or later ([install page](https://paprika3d.com/docs/install)).

```bash
claude plugin marketplace add Keeno-Corp/paprika3d
claude plugin install paprika3d@paprika3d

# per-task skills: screenshot, visual regression, perf, GLB audit, art styles, procedural assets
npx skills add Keeno-Corp/paprika3d
```

## 3. Meshy MCP server

Remote server with sign-in ([Meshy remote MCP](https://docs.meshy.ai/en/api/remote-mcp)):

```bash
claude mcp add -s user --transport http meshy https://mcp.meshy.ai/mcp
# then run /mcp in Claude Code, select meshy, choose Authenticate
```

Or the local server with an API key ([Meshy local MCP](https://docs.meshy.ai/en/api/local-mcp)):

```bash
claude mcp add -s user meshy --env MESHY_API_KEY=msy_YOUR_API_KEY -- npx -y @meshy-ai/meshy-mcp-server
```

## 4. Two Three.js skills for render polish

[threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) is an MIT-licensed set of nine agent skills for Three.js browser games. Two of them are installed here; the other seven are left out on purpose.

| Skill | Decision | Reason |
| --- | --- | --- |
| `threejs-aaa-graphics-builder` | Install | Lighting, materials, render polish and art budgets, which bear on the polish score |
| `threejs-debug-profiler` | Install | Guidance on fixing draw-call, texture, memory and mobile problems that paprika3d measures |
| `threejs-game-ui-designer` | Leave out | Written for game HUDs; panels are built in HeroUI |
| `threejs-qa-release` | Leave out | Duplicates paprika3d's screenshots and tests |
| `threejs-game-director` | Leave out | Runs its own build process over this design |
| `threejs-gameplay-systems` | Leave out | Game loop, physics and controls; the campus has none |
| `threejs-3d-generator` | Leave out | Uses Tripo; a second generator means a second art style |
| `threejs-image-generator`, `threejs-audio-generator` | Leave out | Need Gemini and ElevenLabs keys and bypass AI Gateway |

The repo's one-line installer adds all nine skills globally, so install by hand instead:

```bash
git clone https://github.com/majidmanzarpour/threejs-game-skills /tmp/threejs-game-skills
# copy only these two skill folders into the project (confirm the folder names with ls first)
mkdir -p .claude/skills
cp -r /tmp/threejs-game-skills/skills/threejs-aaa-graphics-builder .claude/skills/
cp -r /tmp/threejs-game-skills/skills/threejs-debug-profiler .claude/skills/
```

These skills target plain Three.js and the repo does not mention React Three Fiber. Their lighting and performance advice applies; their code patterns need translating into React Three Fiber components.

## 5. Context7

For current docs on OpenUI, React Three Fiber, MusicKit and the OpenAI Realtime API. Skip if it is already installed. The command below is the usual one; check Context7's own install page if it fails.

```bash
claude mcp add --transport http context7 https://mcp.context7.com/mcp
```

## Check the installs

Inside Claude Code, run `/mcp` (expect netlify, meshy, context7) and `/plugin` (expect superpowers, paprika3d, and netlify-skills if you used the plugin route). `ls .claude/skills` should show the Netlify skills, the paprika3d skills, `threejs-aaa-graphics-builder` and `threejs-debug-profiler`.

## Keys and environment variables

| Variable | Where | For |
| --- | --- | --- |
| AI Gateway keys and base URLs | Injected by Netlify | All model calls |
| Database connection | Provisioned by Netlify | `@netlify/database` |
| `OPENAI_REALTIME_KEY` | Netlify env | Voice only; named separately so it never overrides the gateway's `OPENAI_API_KEY` |
| `GITHUB_TOKEN` | Netlify env and local | Higher rate limit for enrollment; private repos for owner ingest |
| `APPLE_MUSIC_KEY_ID`, `APPLE_TEAM_ID`, `APPLE_MUSIC_PRIVATE_KEY` | Netlify env | Signing the MusicKit developer token |
| `YOUTUBE_API_KEY` | Local only | Playlist listing |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Local only | Saved episodes |
| `PRODUCTHUNT_TOKEN` | Local only | Upvotes |
| `MESHY_API_KEY` | Local only | Asset generation |

Netlify never overrides a key you set yourself, so setting `OPENAI_API_KEY` by hand would route OpenAI calls around the gateway. The voice key uses a different name for that reason.

A blank template is in `.env.example`.

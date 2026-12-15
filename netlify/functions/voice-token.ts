import type { Config } from "@netlify/functions";
import type { Db } from "./_lib/ctx";

export const config: Config = { path: "/api/voice-token" };

export const MAX_SECONDS = 180;
const DEFAULT_CAP = 40;
const OFF_AIR = "WRHU is off the air for today. Type your question below.";

// The tool definition is the spike's, verbatim: the browser answers it by calling /api/ask.
const TOOLS = [
  {
    type: "function",
    name: "ask_registrar",
    description:
      "Look up facts about the 2026 year being shown on screen (repos, talks watched, hackathons, books). Always call this before answering a question about the year.",
    parameters: { type: "object", properties: { question: { type: "string" } }, required: ["question"] },
  },
];

const INSTRUCTIONS =
  "You are the late-night DJ of WRHU, the Rabbit Hole U campus radio station: warm, dry, brief, never imitating any celebrity or character. " +
  "Answer questions about the 2026 year being shown on screen in one or two short sentences. Always call ask_registrar first and only say what it returns; the host only knows what the lookup tool returns. " +
  "Stay on the 2026 year being shown on screen; for anything else, say in one short line that this station only covers the year and invite a question about it.";

const TRANSCRIPTION_PROMPT = "Names that may come up: Tarik, Rhythm Lab, WRHU, Rabbit Hole U.";

interface Deps {
  db: Db;
  fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
  env?: Record<string, string | undefined>;
}

/**
 * Mints a short-lived OpenAI Realtime client secret (the real key never leaves the server) unless today's
 * session count has reached the ceiling. Count-then-insert is not atomic: parallel requests can overshoot
 * the cap by a few, which is fine for a cost ceiling. The session is recorded only after a successful mint.
 */
export async function mintVoiceToken({ db, fetchFn = fetch, env = process.env }: Deps): Promise<Response> {
  const key = env.OPENAI_REALTIME_KEY;
  if (!key) return Response.json({ message: "Voice is not configured." }, { status: 503 });

  const cap = Number.parseInt(env.VOICE_DAILY_SESSION_CAP ?? "", 10);
  const limit = Number.isFinite(cap) && cap >= 0 ? cap : DEFAULT_CAP;
  const { rows } = await db.query(
    "select count(*)::int as n from voice_sessions where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'",
  );
  if (rows[0].n >= limit) return Response.json({ message: OFF_AIR }, { status: 429 });

  const r = await fetchFn("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      expires_after: { anchor: "created_at", seconds: 120 },
      session: {
        type: "realtime",
        model: "gpt-realtime-2.1",
        instructions: INSTRUCTIONS,
        audio: { input: { transcription: { model: "gpt-4o-mini-transcribe", prompt: TRANSCRIPTION_PROMPT } } },
        tools: TOOLS,
        tool_choice: "auto",
      },
    }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || typeof j.value !== "string") {
    console.error("voice mint failed", r.status, j?.error?.message); // OpenAI's text stays in the server log only
    return Response.json({ message: "The station could not go on air. Type your question below." }, { status: 502 });
  }
  await db.query("insert into voice_sessions default values");
  return Response.json({ value: j.value, expiresAt: j.expires_at, maxSeconds: MAX_SECONDS });
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return Response.json({ message: "POST only." }, { status: 405 });
  try {
    // db.ts calls getDatabase() on import, which throws outside Netlify, so load it only when serving.
    const { getDatabase } = await import("@netlify/database");
    return await mintVoiceToken({ db: getDatabase().pool });
  } catch (e) {
    console.error("voice-token failed", e);
    return Response.json({ message: "The station could not go on air. Type your question below." }, { status: 500 });
  }
};

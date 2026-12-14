// Spike for pre-build test 6: mint a short-lived Realtime key. The real key never leaves the server.
const TOOLS = [{
  type: "function",
  name: "ask_registrar",
  description: "Look up facts about Tarik's 2026 year (repos, talks watched, hackathons, books). Always call this before answering a question about the year.",
  parameters: { type: "object", properties: { question: { type: "string" } }, required: ["question"] },
}];

export default async () => {
  const key = process.env.OPENAI_REALTIME_KEY;
  if (!key) return Response.json({ error: "voice is not configured" }, { status: 503 });
  const r = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      expires_after: { anchor: "created_at", seconds: 120 },
      session: {
        type: "realtime",
        model: "gpt-realtime-2.1",
        instructions: "You are the late-night DJ of WRHU, the Rabbit Hole U campus radio station. Answer questions about Tarik's year in one or two short, warm sentences. Always call ask_registrar first and only say what it returns.",
        audio: { input: { transcription: { model: "gpt-4o-mini-transcribe" } } },
        tools: TOOLS,
        tool_choice: "auto",
      },
    }),
  });
  const j = await r.json();
  if (!r.ok) return Response.json({ error: j.error?.message || "mint failed" }, { status: 502 });
  return Response.json({ value: j.value, expires_at: j.expires_at, model: j.session?.model });
};

export const config = { path: "/api/spike/voice-token" };

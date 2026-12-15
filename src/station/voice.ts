import { lookup, MAX_SESSION_MS, MIC_DENIED, openSession, type Session, type VoiceHandlers, type VoiceSession } from "./session";
import { startSpeechFallback } from "./speechFallback";

export { MAX_SESSION_MS, MIC_DENIED };
export type { VoiceHandlers, VoiceSession, VoiceState } from "./session";

const CALLS = "https://api.openai.com/v1/realtime/calls";
const OFF = "The station could not go on air. Type your question below.";
const DROPPED = "The station went off the air. Type your question below.";
const TOOL = "ask_registrar";
const GRACE_MS = 5_000; // a WebRTC "disconnected" often heals itself
const RESPONSE_WAIT_MS = 3_000;

/**
 * Starts an ON AIR session (S2) and returns at once with a handle whose stop() works at any point, even while the
 * microphone prompt or the connection is still pending. `done` settles when connecting has finished or failed.
 * Call it only from a click handler (M11): the microphone request is the first thing it does, inside the gesture.
 * The tool schema and the DJ's instructions are set when the server mints the secret (voice-token.ts), so the
 * client sends no session.update.
 */
export function beginVoice(h: VoiceHandlers): VoiceSession & { done: Promise<void> } {
  const s = openSession(h);
  const done = run(h, s).catch((e) => {
    if (!s.done) console.error("voice failed", e);
    s.fail(OFF); // no-op when the session already ended (stop, abort)
  });
  return { stop: s.stop, done };
}

/** Same as beginVoice, resolving once connecting has finished. */
export async function startVoice(h: VoiceHandlers): Promise<VoiceSession> {
  const v = beginVoice(h);
  await v.done;
  return { stop: v.stop };
}

async function run(h: VoiceHandlers, s: Session): Promise<void> {
  let mic: MediaStream;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    s.fail(MIC_DENIED);
    return;
  }
  const releaseMic = () => mic.getTracks().forEach((t) => t.stop());
  s.onCleanup(releaseMic); // runs at once if the user stopped while the permission prompt was open
  if (s.done) return; // ...and then nothing below runs, so no token is minted against the daily cap
  s.armConnect();
  await connect(h, s, mic, releaseMic);
}

async function connect(h: VoiceHandlers, s: Session, mic: MediaStream, releaseMic: () => void): Promise<void> {
  const tokenRes = await fetch("/api/voice-token", { method: "POST", signal: s.signal });
  const token = (await tokenRes.json().catch(() => ({}))) as { value?: string; message?: string };
  if (s.done) return;
  if (tokenRes.status === 503) {
    // No OPENAI_REALTIME_KEY on the server (S7): hand this session to browser speech.
    releaseMic();
    await startSpeechFallback(h, s);
    return;
  }
  if (!tokenRes.ok || !token.value) return s.fail(token.message ?? OFF);

  const pc = new RTCPeerConnection();
  s.onCleanup(() => pc.close());
  const audio = document.createElement("audio");
  audio.autoplay = true;
  s.onCleanup(() => (audio.srcObject = null));
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0];
    void audio.play?.()?.catch(() => {});
  };
  let grace: ReturnType<typeof setTimeout> | undefined;
  s.onCleanup(() => clearTimeout(grace));
  pc.onconnectionstatechange = () => {
    clearTimeout(grace);
    if (pc.connectionState === "failed") s.fail(DROPPED);
    else if (pc.connectionState === "disconnected") grace = setTimeout(() => s.fail(DROPPED), GRACE_MS);
  };
  mic.getTracks().forEach((t) => pc.addTrack(t, mic));

  const dc = pc.createDataChannel("oai-events");
  s.onCleanup(() => dc.close());
  const seen = new Set<string>();
  let responding = false; // a response is in flight: a second response.create would be rejected
  let pending = false;
  let waitTimer: ReturnType<typeof setTimeout> | undefined;
  s.onCleanup(() => clearTimeout(waitTimer));
  const send = (o: unknown): boolean => {
    try {
      dc.send(JSON.stringify(o));
      return true;
    } catch {
      s.fail(DROPPED);
      return false;
    }
  };
  const createResponse = () => {
    pending = false;
    clearTimeout(waitTimer);
    if (!s.done) send({ type: "response.create" });
  };
  const requestResponse = () => {
    if (!responding) return createResponse();
    clearTimeout(waitTimer);
    pending = true; // wait for response.done, but never for long
    waitTimer = setTimeout(createResponse, RESPONSE_WAIT_MS);
  };
  dc.addEventListener("open", () => s.live());
  dc.addEventListener("close", () => s.fail(DROPPED));
  dc.addEventListener("error", () => s.fail(DROPPED));
  dc.addEventListener("message", (e) => void onEvent((e as MessageEvent).data));

  async function onEvent(raw: unknown) {
    let ev: { type?: string; name?: string; call_id?: string; arguments?: string };
    try {
      ev = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (ev.type === "response.created") responding = true;
    else if (ev.type === "response.done") {
      responding = false;
      if (pending) createResponse();
    }
    if (ev.type !== "response.function_call_arguments.done" || ev.name !== TOOL || !ev.call_id) return;
    if (seen.has(ev.call_id)) return; // the same call can be announced twice; answer it once
    seen.add(ev.call_id);
    let question = "";
    try {
      question = String(JSON.parse(ev.arguments ?? "{}").question ?? "").trim();
    } catch {
      /* fall through to the apology below */
    }
    const output = question ? await lookup(h, question, s) : "I didn't catch the question.";
    if (s.done) return;
    if (send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: ev.call_id, output } })) requestResponse();
  }

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const res = await fetch(CALLS, {
    method: "POST",
    body: offer.sdp,
    headers: { Authorization: `Bearer ${token.value}`, "Content-Type": "application/sdp" },
    signal: s.signal,
  });
  if (s.done) return;
  if (!res.ok) return s.fail(OFF);
  await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });
}

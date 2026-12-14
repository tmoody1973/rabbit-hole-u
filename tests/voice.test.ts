// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAudio, resetAudio } from "../src/station/audio";
import { getState, resetStore } from "../src/state/store";
import { MIC_DENIED, MAX_SESSION_MS, startVoice } from "../src/station/voice";

// ---- fakes: WebRTC and the microphone do not exist in jsdom ----
class FakeDC extends EventTarget {
  sent: any[] = [];
  closed = false;
  send(s: string) { this.sent.push(JSON.parse(s)); }
  close() { this.closed = true; }
  open() { this.dispatchEvent(new Event("open")); }
  emit(o: unknown) { this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(o) })); }
}
class FakePC {
  static last: FakePC;
  dc = new FakeDC();
  closed = 0;
  tracks: unknown[] = [];
  ontrack: ((e: unknown) => void) | null = null;
  constructor() { FakePC.last = this; }
  addTrack(t: unknown) { this.tracks.push(t); }
  createDataChannel(label: string) { expect(label).toBe("oai-events"); return this.dc; }
  async createOffer() { return { type: "offer", sdp: "v=0 offer" }; }
  async setLocalDescription() {}
  async setRemoteDescription() {}
  close() { this.closed++; }
}

const track = () => ({ stop: vi.fn(), kind: "audio" });
let micTrack: ReturnType<typeof track>;
let fetchMock: ReturnType<typeof vi.fn>;
const urls = () => fetchMock.mock.calls.map((c) => String(c[0]));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const ASK = { pageId: "p1", openui: 'root = TranscriptPage("t","b",[])', spoken: "Twelve repos shipped in March.", building: "workshop", receipts: [], fromStacks: false };

function route(overrides: Record<string, () => Response> = {}) {
  fetchMock = vi.fn(async (url: string) => {
    const hit = Object.entries(overrides).find(([k]) => String(url).includes(k));
    if (hit) return hit[1]();
    if (String(url).includes("/api/voice-token")) return json({ value: "ek_test", expiresAt: 1, maxSeconds: 180 });
    if (String(url).includes("/v1/realtime/calls")) return new Response("v=0 answer", { status: 200 });
    if (String(url).includes("/api/ask")) return json(ASK);
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
}

const handlers = () => ({ onPage: vi.fn(), onState: vi.fn() });
const call = (id: string, q = "what did you ship in March?") => ({
  type: "response.function_call_arguments.done", call_id: id, name: "ask_registrar", arguments: JSON.stringify({ question: q }),
});
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

beforeEach(() => {
  resetAudio();
  resetStore();
  micTrack = track();
  vi.stubGlobal("RTCPeerConnection", FakePC);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [micTrack] })) } });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  route();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function live() {
  const h = handlers();
  const s = await startVoice(h);
  FakePC.last.dc.open();
  return { h, s, pc: FakePC.last, dc: FakePC.last.dc };
}

describe("startVoice", () => {
  it("ducks on start, goes live on channel open, and posts the SDP to /v1/realtime/calls with the ephemeral secret", async () => {
    const { h } = await live();
    expect(getAudio().ducks).toContain("voice");
    expect(h.onState).toHaveBeenCalledWith("connecting");
    expect(h.onState).toHaveBeenLastCalledWith("live");
    const post = fetchMock.mock.calls.find((c) => String(c[0]).includes("/v1/realtime/calls"))!;
    expect((post[1] as RequestInit).headers).toMatchObject({ Authorization: "Bearer ek_test", "Content-Type": "application/sdp" });
    expect(getState().onAir).toBe(true);
  });

  it("a function-call event makes exactly one /api/ask and one function_call_output, then response.create", async () => {
    const { h, dc } = await live();
    dc.emit(call("c1"));
    await flush();
    expect(urls().filter((u) => u.includes("/api/ask"))).toHaveLength(1);
    const askInit = fetchMock.mock.calls.find((c) => String(c[0]).includes("/api/ask"))![1] as RequestInit;
    expect(JSON.parse(String(askInit.body))).toEqual({ campusId: "owner", question: "what did you ship in March?" });
    expect(dc.sent).toEqual([
      { type: "conversation.item.create", item: { type: "function_call_output", call_id: "c1", output: ASK.spoken } },
      { type: "response.create" },
    ]);
    expect(h.onPage).toHaveBeenCalledWith(expect.objectContaining({ pageId: "p1" }));
    // S3: page shown, tower lit, camera flies to the source building.
    expect(getState().page?.pageId).toBe("p1");
    expect(getState().towerUntil).toBeGreaterThan(Date.now());
    expect(getState().flight?.building).toBe("workshop");
  });

  it("ignores a duplicate call_id", async () => {
    const { dc } = await live();
    dc.emit(call("dup"));
    dc.emit(call("dup"));
    await flush();
    expect(urls().filter((u) => u.includes("/api/ask"))).toHaveLength(1);
    expect(dc.sent.filter((m) => m.type === "response.create")).toHaveLength(1);
  });

  it("ignores other tools and malformed events", async () => {
    const { dc } = await live();
    dc.emit({ ...call("x"), name: "something_else" });
    dc.dispatchEvent(new MessageEvent("message", { data: "not json" }));
    await flush();
    expect(urls().some((u) => u.includes("/api/ask"))).toBe(false);
  });

  it("tells the model when the registrar is unreachable instead of going silent", async () => {
    route({ "/api/ask": () => json({ message: "That campus isn't on file." }, 404) });
    const { dc } = await live();
    dc.emit(call("e1"));
    await flush();
    expect(dc.sent[0].item.output).toBe("That campus isn't on file.");
    expect(dc.sent[1]).toEqual({ type: "response.create" });
  });

  it("closes the session at 180 s and releases everything", async () => {
    vi.useFakeTimers();
    const { h, pc, dc } = await live();
    vi.advanceTimersByTime(MAX_SESSION_MS - 1);
    expect(pc.closed).toBe(0);
    vi.advanceTimersByTime(1);
    expect(MAX_SESSION_MS).toBe(180_000);
    expect(h.onState).toHaveBeenLastCalledWith("ended", expect.any(String));
    expect(pc.closed).toBe(1);
    expect(dc.closed).toBe(true);
    expect(micTrack.stop).toHaveBeenCalled();
    expect(getAudio().ducks).toEqual([]);
    expect(getState().onAir).toBe(false);
  });

  it("a 429 shows the ceiling message and does not hold the episode down", async () => {
    route({ "/api/voice-token": () => json({ message: "WRHU is off the air for today. Type your question below." }, 429) });
    const h = handlers();
    await startVoice(h);
    expect(h.onState).toHaveBeenLastCalledWith("error", "WRHU is off the air for today. Type your question below.");
    expect(getAudio().ducks).toEqual([]);
    expect(micTrack.stop).toHaveBeenCalled();
    expect(getState().onAir).toBe(false);
  });

  it("mic denied explains itself, never reaches the token function, and unducks", async () => {
    (navigator.mediaDevices.getUserMedia as any).mockRejectedValueOnce(new DOMException("no", "NotAllowedError"));
    const h = handlers();
    await startVoice(h);
    expect(MIC_DENIED).toBe("WRHU can't hear you. Allow the microphone or type below.");
    expect(h.onState).toHaveBeenLastCalledWith("error", MIC_DENIED);
    expect(urls()).toEqual([]);
    expect(getAudio().ducks).toEqual([]);
  });

  it("stop() is idempotent and unducks once", async () => {
    const { h, s, pc } = await live();
    s.stop();
    s.stop();
    expect(pc.closed).toBe(1);
    expect(h.onState.mock.calls.filter((c) => c[0] === "ended")).toHaveLength(1);
    expect(getAudio().ducks).toEqual([]);
  });

  it("ends when the page is hidden", async () => {
    const { h, pc } = await live();
    window.dispatchEvent(new Event("pagehide"));
    expect(pc.closed).toBe(1);
    expect(h.onState).toHaveBeenLastCalledWith("ended", expect.any(String));
    expect(getAudio().ducks).toEqual([]);
  });

  it("a failed SDP exchange is an error that unducks", async () => {
    route({ "/v1/realtime/calls": () => new Response("nope", { status: 401 }) });
    const h = handlers();
    await startVoice(h);
    expect(h.onState).toHaveBeenLastCalledWith("error", expect.stringContaining("Type your question"));
    expect(getAudio().ducks).toEqual([]);
    expect(FakePC.last.closed).toBe(1);
  });
});

describe("speech fallback (S7)", () => {
  class FakeRec extends EventTarget {
    static last: FakeRec;
    started = 0; stopped = 0; lang = ""; continuous = false; interimResults = false;
    constructor() { super(); FakeRec.last = this; }
    start() { this.started++; }
    stop() { this.stopped++; }
    abort() { this.stopped++; }
    say(text: string) {
      this.dispatchEvent(Object.assign(new Event("result"), { results: [[{ transcript: text }]], resultIndex: 0 }));
    }
  }
  let spoken: string[];
  beforeEach(() => {
    spoken = [];
    vi.stubGlobal("SpeechRecognition", FakeRec);
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} onend: (() => void) | null = null });
    vi.stubGlobal("speechSynthesis", { speak: vi.fn((u: any) => { spoken.push(u.text); u.onend?.(); }), cancel: vi.fn() });
  });

  it("a missing key (503) selects browser speech, which asks and speaks the answer", async () => {
    route({ "/api/voice-token": () => json({ message: "Voice is not configured." }, 503) });
    const h = handlers();
    await startVoice(h);
    expect(h.onState).toHaveBeenLastCalledWith("live");
    expect(FakeRec.last.started).toBe(1);
    expect(urls().some((u) => u.includes("/v1/realtime/calls"))).toBe(false);
    FakeRec.last.say("what did you ship in March?");
    await flush();
    expect(urls().filter((u) => u.includes("/api/ask"))).toHaveLength(1);
    expect(spoken).toEqual([ASK.spoken]);
    expect(getState().flight?.building).toBe("workshop");
    expect(getAudio().ducks).toContain("voice");
  });

  it("without SpeechRecognition (Firefox) says to type below and does not hold audio down", async () => {
    vi.stubGlobal("SpeechRecognition", undefined);
    route({ "/api/voice-token": () => json({ message: "Voice is not configured." }, 503) });
    const h = handlers();
    await startVoice(h);
    expect(h.onState).toHaveBeenLastCalledWith("error", expect.stringContaining("Type your question below"));
    expect(getAudio().ducks).toEqual([]);
  });

  it("stops itself at 180 s and unducks", async () => {
    vi.useFakeTimers();
    route({ "/api/voice-token": () => json({ message: "Voice is not configured." }, 503) });
    const h = handlers();
    await startVoice(h);
    vi.advanceTimersByTime(MAX_SESSION_MS);
    expect(h.onState).toHaveBeenLastCalledWith("ended", expect.any(String));
    expect(FakeRec.last.stopped).toBeGreaterThan(0);
    expect(getAudio().ducks).toEqual([]);
  });
});

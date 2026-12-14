import { afterEach, describe, expect, it, vi } from "vitest";
import { ask, askTranscript, enroll, enrollStatus, getCampus, getPage } from "../../src/shared/api";
import { safeStorage } from "../../src/shared/safeStorage";

const mockFetch = (res: Partial<Response> & { json?: () => Promise<unknown> }) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res));
afterEach(() => vi.unstubAllGlobals());

describe("api.ts (Q2)", () => {
  const calls = {
    getCampus: () => getCampus("owner"),
    ask: () => ask("owner", "what did I learn?"),
    getPage: () => getPage("p1"),
    enroll: () => enroll("tarikmoody"),
    enrollStatus: () => enrollStatus("tarikmoody"),
  };
  for (const [name, call] of Object.entries(calls)) {
    it(`${name} resolves to a user-facing error on a 500`, async () => {
      mockFetch({ ok: false, status: 500, json: async () => ({ stack: "boom at db.ts:12" }) });
      const r = await call();
      expect(r).toHaveProperty("error");
      expect((r as { error: string }).error).not.toMatch(/boom|db\.ts|500/);
      expect((r as { error: string }).error.length).toBeGreaterThan(10);
    });
    it(`${name} resolves to an error when the network is down`, async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
      expect(await call()).toHaveProperty("error");
    });
  }

  it("passes the server's own message through (429 off the air)", async () => {
    mockFetch({ ok: false, status: 429, json: async () => ({ message: "WRHU is off the air for today." }) });
    expect(await ask("owner", "hi")).toEqual({ error: "WRHU is off the air for today.", status: 429 });
  });

  it("returns data on success and posts JSON to /api/ask", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ pageId: "p1" }) });
    vi.stubGlobal("fetch", f);
    expect(await ask("owner", "hi")).toEqual({ data: { pageId: "p1" } });
    expect(f).toHaveBeenCalledWith("/api/ask", expect.objectContaining({ method: "POST", body: JSON.stringify({ campusId: "owner", question: "hi" }) }));
  });

  it("sends a scope when given and kind transcript for the transcript page", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ pageId: "p1" }) });
    vi.stubGlobal("fetch", f);
    await ask("owner", "hi", "lectures");
    expect(JSON.parse(f.mock.calls[0]![1].body)).toEqual({ campusId: "owner", question: "hi", scope: "lectures" });
    await askTranscript("owner");
    expect(JSON.parse(f.mock.calls[1]![1].body)).toEqual({ campusId: "owner", kind: "transcript" });
  });

  it("keeps the HTTP status on a 404 so callers can tell 'expired' from 'down'", async () => {
    mockFetch({ ok: false, status: 404, json: async () => ({}) });
    expect(await getPage("x")).toEqual({ error: "That one isn't on file.", status: 404 });
  });
});

describe("safeStorage (Review Focus 5)", () => {
  it("works when localStorage.setItem throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("quota"); },
    });
    expect(() => safeStorage.setJson("k", [1, 2])).not.toThrow();
    expect(safeStorage.getJson("k", [])).toEqual([1, 2]);
    vi.unstubAllGlobals();
  });
  it("falls back when stored JSON is corrupt", () => {
    safeStorage.set("bad", "{nope");
    expect(safeStorage.getJson("bad", 7)).toBe(7);
  });
});

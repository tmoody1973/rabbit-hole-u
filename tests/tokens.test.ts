import { createVerify, generateKeyPairSync } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { mintVoiceToken } from "../netlify/functions/voice-token";
import { musicToken, resetMusicTokenCache } from "../netlify/functions/music-token";
import { freshDb } from "./helpers/pglite";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
});

const okFetch = () =>
  vi.fn(async (_url: string, _init?: RequestInit): Promise<Response> =>
    Response.json({ value: "ek_test", expires_at: 1_900_000_000, session: { model: "gpt-realtime-2.1" } }),
  );

describe("voice-token", () => {
  it("returns the mint result and sends the spike's session config", async () => {
    const f = okFetch();
    const r = await mintVoiceToken({ db, fetchFn: f, env: { OPENAI_REALTIME_KEY: "sk-test" } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ value: "ek_test", expiresAt: 1_900_000_000, maxSeconds: 180 });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/realtime/client_secrets");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
    const body = JSON.parse(init!.body as string);
    expect(body.session.model).toBe("gpt-realtime-2.1");
    expect(body.session.tools[0]).toMatchObject({ name: "ask_registrar", type: "function" });
    expect(body.session.audio.input.transcription.model).toBe("gpt-4o-mini-transcribe");
    expect(body.session.audio.input.transcription.prompt).toMatch(/Tarik.*Rhythm Lab.*WRHU.*Rabbit Hole U/);
  });

  it("is campus-neutral: the tool and the host speak of the 2026 year on screen, never one person's", async () => {
    const f = okFetch();
    await mintVoiceToken({ db, fetchFn: f, env: { OPENAI_REALTIME_KEY: "sk-test" } });
    const s = JSON.parse(f.mock.calls[0][1]!.body as string).session;
    expect(s.tools[0].description).toContain("the 2026 year being shown on screen");
    expect(s.instructions).toContain("the host only knows what the lookup tool returns");
    expect(s.instructions).toContain("late-night DJ of WRHU");
    expect(`${s.tools[0].description} ${s.instructions}`).not.toMatch(/Tarik/);
  });

  it("503s with no key and never calls OpenAI", async () => {
    const f = okFetch();
    const r = await mintVoiceToken({ db, fetchFn: f, env: {} });
    expect(r.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });

  it("502s without leaking OpenAI's error when the mint fails, and does not count the session", async () => {
    const count = async () => ((await db.query<{ n: number }>("select count(*)::int n from voice_sessions")).rows[0].n);
    const before = await count();
    const f = vi.fn(async (_u: string, _i?: RequestInit): Promise<Response> => Response.json({ error: { message: "sk-secret bad" } }, { status: 401 }));
    const r = await mintVoiceToken({ db, fetchFn: f, env: { OPENAI_REALTIME_KEY: "sk-test" } });
    expect(r.status).toBe(502);
    expect(JSON.stringify(await r.json())).not.toContain("sk-secret");
    expect(await count()).toBe(before);
  });

  it("serves 40 sessions a day, then 429s the 41st with the plain message", async () => {
    await db.query("delete from voice_sessions");
    const f = okFetch();
    const env = { OPENAI_REALTIME_KEY: "sk-test" };
    for (let i = 0; i < 40; i++) expect((await mintVoiceToken({ db, fetchFn: f, env })).status).toBe(200);
    const r = await mintVoiceToken({ db, fetchFn: f, env });
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ message: "WRHU is off the air for today. Type your question below." });
    expect(f).toHaveBeenCalledTimes(40);
  });

  it("honors VOICE_DAILY_SESSION_CAP and ignores yesterday's sessions", async () => {
    await db.query("delete from voice_sessions");
    await db.query("insert into voice_sessions (created_at) values (now() - interval '2 days'), (now() - interval '2 days')");
    const f = okFetch();
    const env = { OPENAI_REALTIME_KEY: "sk-test", VOICE_DAILY_SESSION_CAP: "2" };
    expect((await mintVoiceToken({ db, fetchFn: f, env })).status).toBe(200);
    expect((await mintVoiceToken({ db, fetchFn: f, env })).status).toBe(200);
    expect((await mintVoiceToken({ db, fetchFn: f, env })).status).toBe(429);
  });
});

describe("music-token", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }) as string;
  const env = { APPLE_MUSIC_KEY_ID: "KID1234567", APPLE_TEAM_ID: "TEAM123456", APPLE_MUSIC_PRIVATE_KEY: pem };
  const parts = (t: string) => t.split(".");
  const json = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString());

  it("signs an ES256 JWT with kid, iss and a 12 h expiry that verifies against the public key", () => {
    resetMusicTokenCache();
    const now = 1_800_000_000_000;
    const r = musicToken({ env, now: () => now });
    expect(r.status).toBe(200);
    const [h, p, s] = parts(r.token!);
    expect(json(h)).toEqual({ alg: "ES256", kid: "KID1234567" });
    expect(json(p)).toEqual({ iss: "TEAM123456", iat: now / 1000, exp: now / 1000 + 12 * 3600 });
    const sig = Buffer.from(s, "base64url");
    expect(sig.length).toBe(64); // ieee-p1363, not DER
    const ok = createVerify("SHA256").update(`${h}.${p}`).verify({ key: publicKey, dsaEncoding: "ieee-p1363" }, sig);
    expect(ok).toBe(true);
  });

  it("accepts a \\n-escaped PEM and caches until near expiry", () => {
    resetMusicTokenCache();
    const escaped = { ...env, APPLE_MUSIC_PRIVATE_KEY: pem.replace(/\n/g, "\\n") };
    const t0 = 1_800_000_000_000;
    const a = musicToken({ env: escaped, now: () => t0 }).token;
    expect(musicToken({ env: escaped, now: () => t0 + 3600_000 }).token).toBe(a);
    expect(musicToken({ env: escaped, now: () => t0 + 11.9 * 3600_000 }).token).not.toBe(a);
  });

  it("503s when env is missing and never echoes secrets", () => {
    resetMusicTokenCache();
    const r = musicToken({ env: { APPLE_TEAM_ID: "x" }, now: Date.now });
    expect(r.status).toBe(503);
    expect(r.token).toBeUndefined();
  });
});

import { createSign } from "node:crypto";
import type { Config } from "@netlify/functions";

export const config: Config = { path: "/api/music-token" };

const LIFETIME_S = 12 * 3600;
const REFRESH_BEFORE_S = 600; // re-sign when under ten minutes remain
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

let cached: { token: string; exp: number } | null = null;
export const resetMusicTokenCache = () => {
  cached = null;
};

interface Deps {
  env?: Record<string, string | undefined>;
  now?: () => number;
}

/** MusicKit developer token (ES256 JWT, raw r||s signature), cached in memory for its lifetime. */
export function musicToken({ env = process.env, now = Date.now }: Deps = {}): { status: number; token?: string } {
  const iat = Math.floor(now() / 1000);
  if (cached && cached.exp - REFRESH_BEFORE_S > iat) return { status: 200, token: cached.token };

  const { APPLE_MUSIC_KEY_ID: kid, APPLE_TEAM_ID: iss } = env;
  const pem = (env.APPLE_MUSIC_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"); // env UIs often store the .p8 on one line
  if (!kid || !iss || !pem.includes("PRIVATE KEY")) {
    // Which piece is missing, never the values.
    console.error(`music-token not configured: key id ${kid ? "set" : "missing"}, team id ${iss ? "set" : "missing"}, private key ${pem.includes("PRIVATE KEY") ? "ok" : "missing or malformed"}`);
    return { status: 503 };
  }

  const exp = iat + LIFETIME_S;
  const head = `${b64({ alg: "ES256", kid })}.${b64({ iss, iat, exp })}`;
  const sig = createSign("SHA256").update(head).sign({ key: pem, dsaEncoding: "ieee-p1363" }).toString("base64url");
  cached = { token: `${head}.${sig}`, exp };
  return { status: 200, token: cached.token };
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET") return Response.json({ message: "GET only." }, { status: 405 });
  try {
    const r = musicToken();
    return r.token
      ? Response.json({ token: r.token })
      : Response.json({ message: "Music previews are not configured." }, { status: 503 });
  } catch (e) {
    console.error("music-token failed", e instanceof Error ? e.message : "sign error"); // never the key
    return Response.json({ message: "Music previews are unavailable." }, { status: 500 });
  }
};

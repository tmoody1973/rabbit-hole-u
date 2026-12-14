// Spike for test 7 (Apple half). Local only: signs a MusicKit developer token, serves a sign-in page,
// saves the Replay reply to ingest/out/ (gitignored). Run: node --env-file=.env.local spikes/apple/server.mjs
import { createServer } from "node:http";
import { createSign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const { APPLE_MUSIC_KEY_ID: kid, APPLE_TEAM_ID: iss } = process.env;
const pem = (process.env.APPLE_MUSIC_PRIVATE_KEY || "").replace(/\\n/g, "\n");
if (!kid || !iss || !pem.includes("PRIVATE KEY")) throw new Error("Apple Music env vars missing");

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function developerToken() {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: "ES256", kid })}.${b64({ iss, iat: now, exp: now + 3600 })}`;
  const sig = createSign("SHA256").update(head).sign({ key: pem, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `${head}.${sig}`;
}

const page = readFileSync(new URL("./index.html", import.meta.url), "utf8");
createServer((req, res) => {
  if (req.url === "/token") return res.end(JSON.stringify({ token: developerToken() }));
  if (req.url === "/save" && req.method === "POST") {
    let body = ""; req.on("data", (c) => (body += c));
    return req.on("end", () => { writeFileSync("ingest/out/apple_replay.json", body); console.log("saved", body.length, "bytes"); res.end("ok"); });
  }
  res.setHeader("Content-Type", "text/html"); res.end(page);
}).listen(5178, "127.0.0.1", () => console.log("http://localhost:5178"));

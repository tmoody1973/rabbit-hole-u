import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SECRET =
  /sk-[A-Za-z0-9]{20,}|-----BEGIN (EC )?PRIVATE KEY-----|ghp_[A-Za-z0-9]{30,}|AIza[0-9A-Za-z_-]{30,}/;

describe("secrets (I4)", () => {
  it("no tracked text file contains a key or private key", () => {
    const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
      .split("\0")
      .filter(Boolean);
    const hits: string[] = [];
    for (const f of files) {
      let buf: Buffer;
      try {
        buf = readFileSync(f);
      } catch {
        continue; // tracked but deleted in working tree
      }
      if (buf.subarray(0, 8000).includes(0)) continue; // binary
      if (SECRET.test(buf.toString("utf8"))) hits.push(f);
    }
    expect(hits).toEqual([]);
  });
});

"""Shared ingest layer: env, HTTP, item/passage shapes, JSONL output, report."""
import json
import os
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "ingest" / "out" / "norm"
CACHE_DIR = ROOT / "ingest" / "out" / "cache"

YEAR_START = "2026-01-01T00:00:00Z"
PRE_YEAR_START = "2025-09-01T00:00:00Z"  # reading lists may reach back this far


def load_env(path=None):
    """Tiny .env.local reader. Returns a dict; never prints values."""
    path = Path(path) if path else ROOT / ".env.local"
    env = {}
    if path.exists():
        for line in path.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def get_secret(name):
    return os.environ.get(name) or load_env().get(name) or ""


def github_token():
    tok = get_secret("GITHUB_TOKEN")
    if tok:
        return tok
    return subprocess.run(["gh", "auth", "token"], capture_output=True, text=True).stdout.strip()


def http_get(url, headers=None, timeout=30):
    """GET -> (body_text, response_headers)."""
    req = urllib.request.Request(url, headers={"User-Agent": "rabbit-hole-ingest", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8"), r.headers


def apple_search_url(*terms):
    """Public Apple Music search link; stands in for a track page the source did not give us."""
    return "https://music.apple.com/us/search?term=" + urllib.parse.quote(" ".join(t for t in terms if t))


def make_item(source, source_id, building, title, url, happened_at, summary=None, meta=None):
    return {
        "id": f"{source}:{source_id}",
        "campus_id": "owner",
        "source": source,
        "building": building,
        "title": title,
        "url": url,
        "happened_at": happened_at,
        "summary": summary,
        "meta": meta or {},
    }


def window_ranges(n, size=300, overlap=40):
    """Index ranges (start, end) over n words: windows of `size`, neighbors share `overlap`."""
    if n == 0:
        return []
    step = size - overlap
    out, start = [], 0
    while True:
        end = min(start + size, n)
        out.append((start, end))
        if end >= n:
            return out
        start += step


def chunk_passages(text, size=300, overlap=40):
    words = text.split()
    return [" ".join(words[a:b]) for a, b in window_ranges(len(words), size, overlap)]


def era(happened_at):
    """'2026' | 'pre_2026' (2025-09-01 onward) | None (drop). ISO strings compare lexically."""
    if not happened_at:
        return None
    if happened_at >= YEAR_START and happened_at < "2027-01-01T00:00:00Z":
        return "2026"
    if PRE_YEAR_START <= happened_at < YEAR_START:
        return "pre_2026"
    return None


def write_jsonl(path, rows):
    """Sorted, key-sorted, so reruns produce identical bytes."""
    def key(r):
        return (r["id"],) if "id" in r else (r["item_id"], r["position"], r["body"])
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [json.dumps(r, sort_keys=True, ensure_ascii=False) for r in sorted(rows, key=key)]
    path.write_text("".join(l + "\n" for l in lines), encoding="utf-8")


def report(source, counts, skipped):
    print(f"== {source} ==")
    for k in sorted(counts):
        print(f"  {k}: {counts[k]}")
    print(f"  skipped: {len(skipped)}")
    for s in skipped:
        print(f"    - {s}")

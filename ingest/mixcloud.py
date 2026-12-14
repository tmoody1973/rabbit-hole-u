"""Rhythm Lab Radio archive links from Mixcloud (public API, no auth) -> mixcloud_episode items (station).

Air date comes from the title ("RLR 1.9.26 | ..."); only m.d.26 titles are kept. show_id links to the
`RLR-YYYYMMDD` ids in airplays.jsonl. There is no show-level row, so consumers look up meta.show_id.
"""
import json
import re
import time
from datetime import datetime
from urllib.parse import urlparse

import common

SOURCE = "mixcloud_episode"
START = "https://api.mixcloud.com/rhythmlab/cloudcasts/?limit=100"
DATE_RE = re.compile(r"(?<!\d)(\d{1,2})\.(\d{1,2})\.26(?!\d)")
PREFIX_RE = re.compile(r"^\s*RL(?:R)?\s*\d{1,2}\.\d{1,2}\.\d{2}\s*[|:\-–]?\s*", re.I)

def air_date(title):
    """'RLR 1.9.26 | x' -> '2026-01-09'; None when not a valid m.d.26 date."""
    m = DATE_RE.search(title or "")
    if not m:
        return None
    try:
        return datetime(2026, int(m[1]), int(m[2])).strftime("%Y-%m-%d")
    except ValueError:
        return None

def clean_title(title):
    return PREFIX_RE.sub("", title or "").strip() or (title or "").strip()

def normalize(casts, show_ids):
    """-> (items, unparsed titles). Titles with a non-2026 date are silently out of scope."""
    items, unparsed = [], []
    for c in casts:
        title = c.get("name") or ""
        d = air_date(title)
        if not d:
            if re.search(r"2026|\d{1,2}[.\-/]+\d{1,2}[.\-/]+26\b|\b26\b\s*\|", title):  # other years are out of scope, not a parse failure
                unparsed.append(title)
            continue
        slug = [p for p in urlparse(c["url"]).path.split("/") if p][-1]
        show_id = "RLR-" + d.replace("-", "")
        items.append(common.make_item(
            SOURCE, slug, "station", clean_title(title), c["url"], d + "T00:00:00Z",
            summary=(c.get("description") or "").strip() or None,
            meta={"show_id": show_id if show_id in show_ids else None,
                  "mixcloud_created_time": c.get("created_time"),
                  "audio_length_sec": c.get("audio_length"),
                  "play_count": c.get("play_count"),
                  "tags": [t["name"] for t in c.get("tags") or []]}))
    return items, unparsed

def fetch_all(get=common.http_get, pause=1.0):
    casts, url = [], START
    while url:
        body, _ = get(url)
        page = json.loads(body)
        casts += page.get("data", [])
        url = (page.get("paging") or {}).get("next")
        if url:
            time.sleep(pause)
    return casts

def run(out_dir=common.OUT_DIR, get=common.http_get, pause=1.0):
    air = out_dir / "airplays.jsonl"
    show_ids = {json.loads(l)["show_id"] for l in air.read_text().splitlines() if l.strip()} if air.exists() else set()
    items, unparsed = normalize(fetch_all(get, pause), show_ids)
    common.write_jsonl(out_dir / f"{SOURCE}.jsonl", items)
    matched = sum(1 for i in items if i["meta"]["show_id"])
    common.report(SOURCE, {"items": len(items), "matched_show_id": matched, "airplay_shows": len(show_ids)},
                  [f"unparsed title: {t}" for t in unparsed])
    return items, unparsed

if __name__ == "__main__":
    run()

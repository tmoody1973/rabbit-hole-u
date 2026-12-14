"""Rhythm Lab Radio 2026 playlists -> one item per distinct track + one row per airplay.

Joins the confirmed-releases CSV by Track ID. drive_url and Evidence Notes never reach the output.
"""
import csv
import hashlib
import json
import re
import urllib.parse
from collections import defaultdict

import common

SOURCE = "rhythm_lab"
OUT = common.ROOT / "ingest" / "out"
PLAYLISTS = OUT / "rhythm_lab_2026_playlists.json"
CONFIRMED = OUT / "rhythm_lab_2026_confirmed_releases.csv"


# Public music/press hosts seen in the real CSV. Anything else (Google Docs/Drive, social, unknown) is dropped.
SOURCE_HOSTS = {"music.apple.com", "open.spotify.com", "www.youtube.com", "youtube.com", "soundcloud.com",
                "boomkat.com", "bleep.com", "www.beatport.com", "audiomack.com", "www.shazam.com", "genius.com",
                "pitchfork.com", "www.billboard.com", "www.rollingstone.com", "consequence.net",
                "www.brooklynvegan.com", "www.thelineofbestfit.com", "www.clashmusic.com", "floodmagazine.com",
                "www.bluenote.com", "shop.bluenote.com", "daptonerecords.com", "lexrecords.com", "tru-thoughts.co.uk"}


def public_source_url(url):
    u = urllib.parse.urlparse(url or "")
    host = (u.hostname or "").lower()
    ok = u.scheme == "https" and (host in SOURCE_HOSTS or host.endswith(".bandcamp.com"))
    return url if ok else None


def parse_apple_catalog_id(url):
    """-> (id, source). A ?i=<id> param is the song id and wins over the album id in the path."""
    u = urllib.parse.urlparse(url or "")
    if u.netloc != "music.apple.com":
        return None, None
    i = urllib.parse.parse_qs(u.query).get("i", [""])[0]
    if i.isdigit():
        return i, "i_param"
    last = u.path.rstrip("/").rsplit("/", 1)[-1]
    return (last, "path") if last.isdigit() else (None, None)


def load_confirmed(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return {r["Track ID"]: r for r in csv.DictReader(f)}


def _release_meta(c):
    cid, src = parse_apple_catalog_id(c["Primary Source"])
    return {"release_date": c["Release Date"], "release_type": c["Type"], "single_date": c["Single Date"] or None,
            "album_date": c["Album Date"] or None, "release_confidence": c["Confidence"],
            "release_source_url": public_source_url(c["Primary Source"]), "apple_catalog_id": cid, "apple_catalog_id_source": src}


def track_key(t):
    """The playlist Track ID, or for the few tracks without one a stable hash of normalized artist + title."""
    if t["track_id"]:
        return t["track_id"]
    norm = lambda x: re.sub(r"[^a-z0-9]+", " ", x.lower()).strip()
    return "h-" + hashlib.sha1(f"{norm(t['artist'])}|{norm(t['title'])}".encode()).hexdigest()[:10]


def normalize(data, confirmed):
    """-> (items, airplays). First play (by date) supplies the track's descriptive fields."""
    plays = defaultdict(list)
    airplays = []
    for s in sorted(data["shows"], key=lambda s: s["date"]):
        for t in s["tracks"]:
            plays[track_key(t)].append((s["date"], t))
            airplays.append({"id": f"{s['show_id']}:{t['hour']}:{t['position']}", "show_id": s["show_id"],
                             "date": s["date"], "show_title": s["title"], "theme": s["theme"],
                             "is_special": s["is_themed_special"], "hour": t["hour"], "position": t["position"],
                             "track_item_id": f"{SOURCE}:{track_key(t)}"})
    items = []
    for tid, ps in plays.items():
        first_date, t = ps[0]
        c = confirmed.get(tid)
        meta = {"artist": t["artist"], "featuring": t["featuring"] or None, "release": t["release"] or None,
                "label": t["label"] or None, "release_date": t["release_date"] or None, "status": t["release_status"],
                "first_aired": t["first_ever_play"], "plays_2026": len(ps), "new_to_show": t["new_to_show_in_2026"],
                "all_time_plays": t["all_time_plays"], "new_in_2026": c is not None}
        if c:
            meta.update(_release_meta(c))
        url = (c and public_source_url(c["Primary Source"])) or common.apple_search_url(t["artist"], t["title"])
        items.append(common.make_item(SOURCE, tid, "station", f"{t['artist']} - {t['title']}", url,
                                      f"{first_date}T00:00:00Z", meta=meta))
    return items, airplays


def run(out_dir=common.OUT_DIR, playlists=PLAYLISTS, confirmed=CONFIRMED):
    data = json.loads(playlists.read_text())
    conf = load_confirmed(confirmed)
    items, airplays = normalize(data, conf)
    missing = sorted(set(conf) - {i["id"].split(":", 1)[1] for i in items})
    common.write_jsonl(out_dir / f"{SOURCE}.jsonl", items)
    common.write_jsonl(out_dir / "airplays.jsonl", airplays)
    common.report(SOURCE, {"shows": len(data["shows"]), "airplays": len(airplays), "distinct_tracks": len(items),
                           "new_in_2026": sum(i["meta"]["new_in_2026"] for i in items),
                           "with_apple_catalog_id": sum(bool(i["meta"].get("apple_catalog_id")) for i in items)},
                  [f"confirmed Track ID not in playlists: {m}" for m in missing])


if __name__ == "__main__":
    run()

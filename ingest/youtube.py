"""YouTube playlists -> items (lecture_hall) + timestamped transcript passages."""
import json
import socket
import sys
import time
from urllib.parse import urlencode

from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import (
    AgeRestricted, IpBlocked, NoTranscriptFound, RequestBlocked, TranscriptsDisabled, VideoUnavailable,
)

import common

SOURCE = "youtube"
PLAYLISTS = {
    "PLWUk6JG8Ix7E": "AI/Coding Tutorials",
    "PLbR5w7sygwBY": "recipes",
}
API = "https://www.googleapis.com/youtube/v3/"
# Definitive "this video has no transcript" answers (cached); anything else is transient.
NO_TRANSCRIPT = (NoTranscriptFound, TranscriptsDisabled, VideoUnavailable, AgeRestricted)
# `--partial`: when YouTube blocks this IP, keep going with what is cached; the rest get the spec's title+description
# fallback, and are NOT cached, so a later run can still fetch them.
ALLOW_PARTIAL = "--partial" in sys.argv
_blocked = False


def _api(endpoint, **params):
    params["key"] = common.get_secret("YOUTUBE_API_KEY")
    body, _ = common.http_get(API + endpoint + "?" + urlencode(params))
    return json.loads(body)


def fetch_playlist(pid):
    """-> (playlist title, [{video_id, title, added}]) ; `added` = playlist item's publishedAt."""
    title = _api("playlists", part="snippet", id=pid)["items"][0]["snippet"]["title"]
    items, token = [], None
    while True:
        params = dict(part="snippet", playlistId=pid, maxResults=50)
        if token:
            params["pageToken"] = token
        data = _api("playlistItems", **params)
        for it in data["items"]:
            sn = it["snippet"]
            items.append({"video_id": sn["resourceId"]["videoId"], "title": sn["title"],
                          "added": sn["publishedAt"]})
        token = data.get("nextPageToken")
        if not token:
            return title, items


def fetch_videos(ids):
    """-> {video_id: {description, channel}} (private/deleted videos are absent)."""
    out = {}
    for i in range(0, len(ids), 50):
        data = _api("videos", part="snippet", id=",".join(ids[i:i + 50]))
        for v in data["items"]:
            out[v["id"]] = {"description": v["snippet"].get("description", ""),
                            "channel": v["snippet"].get("channelTitle", "")}
    return out


def fetch_transcript(video_id):
    """-> [(start_second, text)] or None when the video has no transcript. Cached locally."""
    global _blocked
    cache = common.CACHE_DIR / "yt_transcripts" / f"{video_id}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    if _blocked:
        return None
    try:
        snippets = YouTubeTranscriptApi().fetch(video_id)
        segs = [[int(s.start), s.text.replace("\n", " ")] for s in snippets]
    except NO_TRANSCRIPT:
        segs = None
    except (IpBlocked, RequestBlocked):
        # YouTube throttles after ~25 quick requests. Cached progress is kept; rerun later to resume.
        if ALLOW_PARTIAL:
            _blocked = True
            return None
        raise SystemExit(f"YouTube blocked this IP at {video_id}; {len(list(cache.parent.glob('*.json')))} "
                         "transcripts cached. Wait and rerun (nothing written).")
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(segs))
    return segs


def transcript_passages(item_id, segs):
    """~300-word passages, 40-word overlap; position = start second of the first segment."""
    words, starts = [], []
    for start, text in segs:
        for w in text.split():
            words.append(w)
            starts.append(start)
    return [{"item_id": item_id, "position": starts[a], "body": " ".join(words[a:b])}
            for a, b in common.window_ranges(len(words))]


def run(out_dir=common.OUT_DIR, playlists=PLAYLISTS):
    items, passages, skipped, counts = {}, [], [], {"fetched": 0, "dropped_old": 0}
    for pid in playlists:
        ptitle, entries = fetch_playlist(pid)
        counts["fetched"] += len(entries)
        kept = []
        for e in entries:
            if common.era(e["added"]) is None:
                counts["dropped_old"] += 1
            elif f"{SOURCE}:{e['video_id']}" not in items:
                kept.append(e)
        details = fetch_videos([e["video_id"] for e in kept])
        for e in kept:
            vid = e["video_id"]
            if vid not in details:
                skipped.append(f"{vid} ({e['title']}): private or deleted")
                continue
            d = details[vid]
            print(f"  transcript {vid}", file=sys.stderr, flush=True)
            cached = (common.CACHE_DIR / 'yt_transcripts' / f'{vid}.json').exists()
            segs = fetch_transcript(vid)
            time.sleep(0 if cached or _blocked else 4)  # YouTube throttles fast clients
            # happened_at = playlistItem publishedAt = when added to the playlist (the only 'added' date the API gives)
            meta = {"channel": d["channel"], "video_id": vid, "playlist": ptitle,
                    "has_transcript": bool(segs), "date_basis": "playlist_added"}
            if common.era(e["added"]) == "pre_2026":
                meta["pre_2026"] = True
            item = common.make_item(SOURCE, vid, "lecture_hall", e["title"],
                                    f"https://www.youtube.com/watch?v={vid}", e["added"],
                                    summary=d["description"][:500] or None, meta=meta)
            items[item["id"]] = item
            if segs:
                passages += transcript_passages(item["id"], segs)
            else:
                skipped.append(f"{vid} ({e['title']}): no transcript")
                passages.append({"item_id": item["id"], "position": 0,
                                 "body": f"{e['title']}\n\n{d['description']}".strip()})
    common.write_jsonl(out_dir / f"{SOURCE}.jsonl", list(items.values()))
    common.write_jsonl(out_dir / f"{SOURCE}.passages.jsonl", passages)
    counts.update(items=len(items), passages=len(passages))
    common.report(SOURCE, counts, skipped)


if __name__ == "__main__":
    socket.setdefaulttimeout(30)  # youtube-transcript-api sets no timeout; a stalled request would hang forever
    run()

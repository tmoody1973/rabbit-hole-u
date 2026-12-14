import json

import common
import youtube

PLAYLISTS = {"PLTEST": "AI/Coding Tutorials"}


def fake(monkeypatch):
    items = [
        {"video_id": "vidA", "title": "Has transcript", "added": "2026-03-01T10:00:00Z"},
        {"video_id": "vidB", "title": "No transcript", "added": "2026-04-01T10:00:00Z"},
        {"video_id": "vidOld", "title": "From 2025", "added": "2025-03-01T10:00:00Z"},
        {"video_id": "vidPre", "title": "Late 2025", "added": "2025-10-01T10:00:00Z"},
    ]
    monkeypatch.setattr(youtube, "fetch_playlist", lambda pid: ("AI/Coding Tutorials", items))
    monkeypatch.setattr(
        youtube, "fetch_videos",
        lambda ids: {i: {"description": f"desc {i}", "channel": "Chan"} for i in ids},
    )
    segs = [(float(i * 5), " ".join(f"s{i}w{j}" for j in range(10))) for i in range(100)]
    monkeypatch.setattr(youtube, "fetch_transcript", lambda vid: segs if vid != "vidB" else None)
    monkeypatch.setattr(youtube.time, "sleep", lambda s: None)


def read(p):
    return [json.loads(l) for l in p.read_text().splitlines()]


def test_run_items_passages_and_filter(monkeypatch, tmp_path, capsys):
    fake(monkeypatch)
    youtube.run(tmp_path, PLAYLISTS)
    items = {i["id"]: i for i in read(tmp_path / "youtube.jsonl")}
    assert "youtube:vidOld" not in items  # 2025-03 dropped
    assert items["youtube:vidPre"]["meta"]["pre_2026"] is True
    a = items["youtube:vidA"]
    assert a["building"] == "lecture_hall" and a["happened_at"] == "2026-03-01T10:00:00Z"
    assert a["meta"] == {"channel": "Chan", "video_id": "vidA", "playlist": "AI/Coding Tutorials",
                         "has_transcript": True, "date_basis": "playlist_added"}
    ps = read(tmp_path / "youtube.passages.jsonl")
    pa = sorted((p for p in ps if p["item_id"] == "youtube:vidA"), key=lambda p: p["position"])
    assert pa[0]["position"] == 0 and len(pa) > 1
    assert pa[1]["position"] == 130  # window 2 starts at word 260 -> segment 26 -> 26*5 s
    # I3: no transcript -> skipped in report, still has a title+description passage
    assert items["youtube:vidB"]["meta"]["has_transcript"] is False
    pb = [p for p in ps if p["item_id"] == "youtube:vidB"]
    assert len(pb) == 1 and "No transcript" in pb[0]["body"] and "desc vidB" in pb[0]["body"]
    out = capsys.readouterr().out
    assert "vidB" in out and "no transcript" in out.lower()


def test_run_twice_byte_identical(monkeypatch, tmp_path):
    fake(monkeypatch)
    youtube.run(tmp_path, PLAYLISTS)
    first = [(tmp_path / n).read_bytes() for n in ("youtube.jsonl", "youtube.passages.jsonl")]
    youtube.run(tmp_path, PLAYLISTS)
    second = [(tmp_path / n).read_bytes() for n in ("youtube.jsonl", "youtube.passages.jsonl")]
    assert first == second

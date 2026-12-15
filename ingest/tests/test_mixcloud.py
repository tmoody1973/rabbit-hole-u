import json

import mixcloud


def cast(name, slug, **kw):
    return {"name": name, "url": f"https://www.mixcloud.com/rhythmlab/{slug}/", "created_time": "2026-01-10T01:00:00Z",
            "audio_length": 7200, "play_count": 5, "tags": [{"name": "jazz"}], **kw}


def test_air_date_and_clean_title():
    assert mixcloud.air_date("RLR 1.9.26 | Patrice Rushen") == "2026-01-09"
    assert mixcloud.air_date("RL12.8.23") is None and mixcloud.air_date("RLR 13.40.26") is None
    assert mixcloud.clean_title("RLR 1.9.26 | Patrice Rushen, X") == "Patrice Rushen, X"


def test_normalize_matches_show_and_drops_other_years():
    casts = [cast("RLR 1.9.26 | A", "a", description=" hi "), cast("RLR 1.10.26 | B", "b"),
             cast("RL12.8.23", "old"), cast("RLR 1-9-26 | dashed", "m"), cast("Rhythm Lab Radio | July 26, 2019", "j")]
    items, unparsed = mixcloud.normalize(casts, {"RLR-20260109"})
    a, b = items
    assert a["id"] == "mixcloud_episode:a" and a["building"] == "station" and a["happened_at"] == "2026-01-09T00:00:00Z"
    assert a["summary"] == "hi" and a["meta"]["show_id"] == "RLR-20260109" and a["meta"]["audio_length_sec"] == 7200
    assert a["meta"]["tags"] == ["jazz"] and b["meta"]["show_id"] is None and b["summary"] is None
    assert unparsed == ["RLR 1-9-26 | dashed"]


def test_run_follows_paging_and_writes(tmp_path):
    pages = {mixcloud.START: {"data": [cast("RLR 1.9.26 | A", "a")], "paging": {"next": "https://p2"}},
             "https://p2": {"data": [cast("RLR 1.16.26 | B", "b")]}}
    (tmp_path / "airplays.jsonl").write_text(json.dumps({"show_id": "RLR-20260116"}) + "\n")
    mixcloud.run(tmp_path, get=lambda u: (json.dumps(pages[u]), {}), pause=0)
    rows = [json.loads(l) for l in (tmp_path / "mixcloud_episode.jsonl").read_text().splitlines()]
    assert [r["meta"]["show_id"] for r in rows] == [None, "RLR-20260116"]

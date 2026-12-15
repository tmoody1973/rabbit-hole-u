"""Owner-only sources. Synthetic fixtures; real-data checks skip when ingest/out is absent."""
import csv
import json

import pytest

import apple_purchases
import audible
import common
import podcasts
import rhythm_lab
import spotify

OUT = common.ROOT / "ingest" / "out"
real = pytest.mark.skipif(not (OUT / "rhythm_lab_2026_playlists.json").exists(), reason="no local ingest/out data")


def rows(path):
    return [json.loads(l) for l in path.read_text().splitlines()]


# ---- Apple purchases ----
APPLE = [
    {"year": "2026", "mon": "MAR", "name": "Song A", "by": "Artist A", "price": "$0.99"},
    {"year": "2026", "mon": "MAR", "name": "Song A", "by": "Artist A", "price": "$0.99"},
    {"year": "2026", "mon": "DEC", "name": "Apple Music", "by": "Renews Jan 6, 2027", "price": "$11.99"},
    {"year": "2026", "mon": "NOV", "name": "Apple Music", "by": "Nov 6, 2026 - Dec 6, 2026", "price": "$11.99"},
]


def test_apple_drops_subscriptions_and_price(tmp_path):
    saved = tmp_path / "a.json"
    saved.write_text(json.dumps(APPLE))
    apple_purchases.run(tmp_path, saved)
    text = (tmp_path / "apple_purchase.jsonl").read_text()
    out = rows(tmp_path / "apple_purchase.jsonl")
    assert len(out) == 2 and len({i["id"] for i in out}) == 2  # repeat purchase keeps two ids
    assert "$" not in text and "price" not in text and "order" not in text.lower()
    assert out[0]["meta"] == {"artist": "Artist A", "purchase_date": "2026-03-01", "date_precision": "month"}
    assert out[0]["building"] == "station" and out[0]["happened_at"] == "2026-03-01T00:00:00Z"


# ---- Audible ----
def test_audible_normalize_and_stats_hours():
    lib = [{"asin": "A1", "title": "T", "subtitle": "S", "authors": "Au", "narrators": "Na", "genres": "G",
            "runtime_length_min": 60, "cover_url": "c", "percent_complete": 5.0, "is_finished": False,
            "date_added": "2026-02-03T12:00:00Z"},
           {"asin": "A0", "title": "Old", "subtitle": "", "authors": "", "narrators": "", "genres": "",
            "runtime_length_min": 1, "cover_url": "", "percent_complete": 0, "is_finished": True,
            "date_added": "2021-01-01T00:00:00Z"}]
    items = audible.normalize(lib, {"A1": True})
    assert [i["id"] for i in items] == ["audible:A1"]
    assert items[0]["building"] == "library" and items[0]["meta"]["borrowed"] is True
    assert items[0]["meta"]["runtime_min"] == 60


def test_audible_stats_months_sum_to_hours():
    stats = {"aggregated_monthly_listening_stats": [
        {"aggregated_sum": 3_600_000.0, "interval_identifier": "2026-03", "unit": "Milliseconds"},
        {"aggregated_sum": 1_800_000.0, "interval_identifier": "2026-04", "unit": "Milliseconds"},
        {"aggregated_sum": 9e9, "interval_identifier": "2025-12", "unit": "Milliseconds"}]}
    h = audible.month_hours(stats)
    assert h["months"] == {"2026-03": 1.0, "2026-04": 0.5} and h["total_hours_2026"] == 1.5


def test_audible_run_falls_back_to_saved_files(tmp_path, monkeypatch):
    def boom():
        raise RuntimeError("no cli")
    monkeypatch.setattr(audible, "fetch_library", boom)
    saved = tmp_path / "saved"
    saved.mkdir()
    (saved / "audible_all.json").write_text("[]")
    (saved / "audible_stats_2026.json").write_text(json.dumps({"aggregated_monthly_listening_stats": [
        {"aggregated_sum": 7_200_000.0, "interval_identifier": "2026-01", "unit": "Milliseconds"}]}))
    audible.run(tmp_path / "o", saved)
    assert json.loads((tmp_path / "o" / "audible_stats.json").read_text())["total_hours_2026"] == 2.0


@real
def test_audible_saved_stats_are_23_5_hours():
    saved = json.loads((OUT / "audible_stats_2026.json").read_text())
    assert abs(audible.month_hours(saved)["total_hours_2026"] - 23.5) <= 0.1


# ---- Rhythm Lab ----
def trk(tid, pos, **kw):
    return {"hour": 1, "position": pos, "artist": f"Art {tid}", "title": f"Ti {tid}", "featuring": "", "as_written": "x",
            "track_id": tid, "first_ever_play": "2026-01-09", "new_to_show_in_2026": True, "all_time_plays": 1,
            "release_status": "likely_catalog", "release": "", "label": "", "release_date": "", **kw}


def show(sid, date, tracks, **kw):
    return {"show_id": sid, "date": date, "title": sid, "theme": "", "is_themed_special": False, "is_evergreen": False,
            "track_count": len(tracks), "drive_url": "https://docs.google.com/document/d/SECRET", "tracks": tracks, **kw}


PLAYLISTS = {"shows": [show("S1", "2026-01-09", [trk("T1", 1), trk("T2", 2)]),
                       show("S2", "2026-01-16", [trk("T1", 1), trk("T3", 2)], theme="West Coast", is_themed_special=True)]}
CONFIRMED = [{"Release Date": "2026-01-02", "Month": "January 2026", "Artist": "Art T2", "Title": "Ti T2", "Featuring": "",
              "Release": "R", "Type": "Single", "Single Date": "2026-01-02", "Album Date": "2026-02-01",
              "First Aired": "2026-01-09", "Plays 2026": "1", "Track ID": "T2", "Confidence": "high",
              "Primary Source": "https://music.apple.com/us/album/foo/111?i=222", "Evidence Notes": "PRIVATE NOTE TEXT"}]


def write_csv(path, recs):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(recs[0]))
        w.writeheader()
        w.writerows(recs)


def run_rl(tmp_path):
    p = tmp_path / "p.json"
    p.write_text(json.dumps(PLAYLISTS))
    c = tmp_path / "c.csv"
    write_csv(c, CONFIRMED)
    rhythm_lab.run(tmp_path / "o", p, c)
    return tmp_path / "o"


def test_rhythm_lab_tracks_without_id_get_distinct_stable_ids(tmp_path):
    data = {"shows": [show("S1", "2026-01-09", [trk("", 1, artist="A", title="One"), trk("", 2, artist="B", title="Two")]),
                      show("S2", "2026-01-16", [trk("", 1, artist="a", title="One!")])]}
    items, plays = rhythm_lab.normalize(data, {})
    ids = {i["id"] for i in items}
    assert len(ids) == 2 and all(len(i.split(":", 1)[1]) > 2 for i in ids)
    assert {p["track_item_id"] for p in plays} == ids
    assert [i for i in items if i["title"] == "A - One"][0]["meta"]["plays_2026"] == 2


def test_rhythm_lab_items_airplays_and_join(tmp_path):
    o = run_rl(tmp_path)
    items = {i["id"]: i for i in rows(o / "rhythm_lab.jsonl")}
    plays = rows(o / "airplays.jsonl")
    assert set(items) == {"rhythm_lab:T1", "rhythm_lab:T2", "rhythm_lab:T3"} and len(plays) == 4
    assert items["rhythm_lab:T1"]["meta"]["plays_2026"] == 2
    assert items["rhythm_lab:T2"]["meta"]["new_in_2026"] is True
    assert items["rhythm_lab:T1"]["meta"]["new_in_2026"] is False
    m = items["rhythm_lab:T2"]["meta"]
    assert (m["release_date"], m["release_type"], m["single_date"], m["album_date"], m["release_confidence"]) == \
        ("2026-01-02", "Single", "2026-01-02", "2026-02-01", "high")
    assert m["apple_catalog_id"] == "222" and m["apple_catalog_id_source"] == "i_param"
    special = [p for p in plays if p["show_id"] == "S2"][0]
    assert special["is_special"] is True and special["theme"] == "West Coast"
    assert special["track_item_id"] in items and set(special) >= {"show_id", "date", "show_title", "theme",
                                                                  "is_special", "hour", "position", "track_item_id"}


BANNED = ("drive_url", "docs.google.com", "drive.google", "PRIVATE NOTE")


def test_rhythm_lab_never_emits_drive_url_or_evidence_notes(tmp_path):
    o = run_rl(tmp_path)
    files = list(o.iterdir())
    assert files
    for f in files:
        assert not any(b in f.read_text() for b in BANNED), f.name


def test_rhythm_lab_drops_non_music_primary_source(tmp_path):
    for bad in ("https://docs.google.com/document/d/SECRET", "https://drive.google.com/file/d/x", "http://music.apple.com/x/1",
                "https://www.instagram.com/p/x"):
        CONFIRMED[0]["Primary Source"] = bad
        o = run_rl(tmp_path)
        t2 = {i["id"]: i for i in rows(o / "rhythm_lab.jsonl")}["rhythm_lab:T2"]
        assert t2["meta"]["release_source_url"] is None
        assert t2["url"].startswith("https://music.apple.com/us/search?term=")
        assert not any(b in (o / f).read_text() for b in BANNED for f in ("rhythm_lab.jsonl", "airplays.jsonl"))
    CONFIRMED[0]["Primary Source"] = "https://music.apple.com/us/album/foo/111?i=222"
    assert rhythm_lab.public_source_url("https://artist.bandcamp.com/track/x")


@pytest.mark.parametrize("url,expect", [
    ("https://music.apple.com/us/album/foo/111?i=222", ("222", "i_param")),
    ("https://music.apple.com/us/song/foo-bar/333", ("333", "path")),
    ("https://music.apple.com/pg/album/champion-sound-single/1860148439", ("1860148439", "path")),
    ("https://saultglobal.bandcamp.com/track/x", (None, None)),
    ("", (None, None))])
def test_apple_catalog_id_parsing(url, expect):
    assert rhythm_lab.parse_apple_catalog_id(url) == expect


@real
def test_rhythm_lab_real_counts(tmp_path):
    rhythm_lab.run(tmp_path)
    items = rows(tmp_path / "rhythm_lab.jsonl")
    assert len(rows(tmp_path / "airplays.jsonl")) == 1101 and len(items) == 1038
    assert sum(i["meta"]["new_in_2026"] for i in items) == 356
    assert len({json.loads(l)["show_id"] for l in (tmp_path / "airplays.jsonl").read_text().splitlines()}) == 39
    for f in tmp_path.iterdir():
        assert not any(b in f.read_text() for b in BANNED), f.name


# ---- Spotify (no network) ----
def test_spotify_pkce_challenge_matches_rfc7636_example():
    # RFC 7636 appendix B
    assert spotify.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"


def test_spotify_auth_url_has_pkce_and_redirect():
    u = spotify.auth_url("cid", "chal", "st")
    assert "code_challenge_method=S256" in u and "client_id=cid" in u and "state=st" in u
    assert "redirect_uri=http%3A%2F%2F127.0.0.1%3A8767%2Fcallback" in u and "client_secret" not in u


def test_spotify_normalize_top_saved_and_episodes():
    track = {"id": "t1", "name": "Song", "artists": [{"name": "Ar"}], "album": {"name": "Al", "release_date": "2026-01-01"},
             "external_urls": {"spotify": "https://open.spotify.com/track/t1"}, "uri": "spotify:track:t1"}
    artist = {"id": "a1", "name": "Ar", "genres": ["jazz"], "external_urls": {"spotify": "https://open.spotify.com/artist/a1"}}
    saved = [{"added_at": "2026-05-01T00:00:00Z", "track": track},
             {"added_at": "2024-05-01T00:00:00Z", "track": {**track, "id": "t0"}}]
    eps = [{"added_at": "2026-06-01T00:00:00Z", "episode": {"id": "e1", "name": "Ep", "description": "d",
            "show": {"name": "Sh"}, "release_date": "2026-05-30", "duration_ms": 60000,
            "external_urls": {"spotify": "https://open.spotify.com/episode/e1"}}}]
    tr = spotify.track_items(top={"long_term": [track], "medium_term": [track]}, top_artists={"long_term": [artist]}, saved=saved)
    by = {i["id"]: i for i in tr}
    assert "spotify_track:t1" in by and "spotify_track:t0" not in by  # 2024 save dropped
    assert by["spotify_track:t1"]["meta"]["added_at"] == "2026-05-01T00:00:00Z"
    assert by["spotify_track:t1"]["meta"]["top_ranges"] == {"long_term": 1, "medium_term": 1}
    assert by["spotify_artist:a1"]["building"] == "station"
    ep = spotify.episode_items(eps)
    assert ep[0]["id"] == "spotify_episode:e1" and ep[0]["happened_at"] == "2026-06-01T00:00:00Z"


def test_spotify_refresh_token_cached_not_printed(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(spotify, "TOKEN_FILE", tmp_path / "spotify_token.json")
    spotify.save_refresh_token("SECRET_REFRESH")
    assert spotify.load_refresh_token() == "SECRET_REFRESH"
    assert "SECRET_REFRESH" not in capsys.readouterr().out
    assert oct((tmp_path / "spotify_token.json").stat().st_mode & 0o777) == "0o600"


def test_spotify_skips_null_local_and_removed_rows():
    track = {"id": "t1", "name": "Song", "artists": [{"name": "Ar"}], "album": {"name": "Al"}, "uri": "u",
             "external_urls": {"spotify": "https://open.spotify.com/track/t1"}}
    local = {"id": None, "name": "Local", "is_local": True, "artists": [{"name": "X"}], "album": {"name": "A"}, "uri": "spotify:local:x",
             "external_urls": {}}
    saved = [{"added_at": "2026-05-01T00:00:00Z", "track": track}, {"added_at": "2026-05-02T00:00:00Z", "track": None},
             {"added_at": "2026-05-03T00:00:00Z", "track": local}]
    skipped = {}
    items = spotify.track_items({"long_term": [None, local, track]}, {}, saved, skipped=skipped)
    assert [i["id"] for i in items] == ["spotify_track:t1"]
    assert skipped == {"top track": 2, "saved track": 2}
    eps = [{"added_at": "2026-06-01T00:00:00Z", "episode": None}, {"added_at": "2026-06-01T00:00:00Z", "episode": {"id": None}}]
    skipped = {}
    assert spotify.episode_items(eps, skipped=skipped) == [] and skipped == {"saved episode (removed)": 2}


def _free_port():
    import socket
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def test_spotify_wait_ignores_stray_requests_then_takes_code():
    import threading
    import time
    import urllib.error
    import urllib.request
    port, result = _free_port(), {}
    t = threading.Thread(target=lambda: result.update(code=spotify._wait_for_code("st", port, timeout=10)))
    t.start()
    time.sleep(0.3)
    with pytest.raises(urllib.error.HTTPError) as e:  # favicon-style request: no code, must not end the wait
        urllib.request.urlopen(f"http://127.0.0.1:{port}/favicon.ico")
    assert e.value.code == 404 and t.is_alive()
    urllib.request.urlopen(f"http://127.0.0.1:{port}/callback?code=abc&state=st").read()
    t.join(5)
    assert result == {"code": "abc"}


def test_spotify_wait_times_out():
    with pytest.raises(RuntimeError, match="timed out"):
        spotify._wait_for_code("st", _free_port(), timeout=0.3)


# ---- Podcasts ----
FEED = """<?xml version="1.0"?><rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" version="2.0"><channel>
<title>Show</title><itunes:author>Radio Milwaukee</itunes:author>
<item><guid>g1</guid><title>New one</title><pubDate>Fri, 20 Nov 2026 12:00:00 -0000</pubDate><link>https://x/1</link>
<description>&lt;p&gt;Hello &lt;b&gt;world&lt;/b&gt;&lt;/p&gt;</description><itunes:duration>33:11</itunes:duration><enclosure url="https://dts.podtrac.com/redirect.mp3/x/a.mp3" type="audio/mpeg" length="1"/></item>
<item><guid>g0</guid><title>Old</title><pubDate>Fri, 20 Nov 2020 12:00:00 -0000</pubDate></item></channel></rss>"""


def test_podcast_feed_parse_filters_to_2026_and_strips_html():
    author, items = podcasts.parse_feed(FEED, "this_bites", "This Bites")
    assert author == "Radio Milwaukee" and len(items) == 1
    i = items[0]
    assert i["source"] == "own_podcast" and i["building"] == "station" and i["happened_at"] == "2026-11-20T12:00:00Z"
    assert i["summary"] == "Hello world" and i["meta"]["show"] == "This Bites" and i["meta"]["duration"] == "33:11"
    assert i["meta"]["audio_url"] == "https://dts.podtrac.com/redirect.mp3/x/a.mp3"


def test_podcast_rejects_feed_with_wrong_author():
    with pytest.raises(ValueError):
        podcasts.check_author("Someone Else", "This Bites")


@pytest.mark.parametrize("enc", ["", '<enclosure url="http://dts.podtrac.com/a.mp3" type="audio/mpeg"/>', '<enclosure url="  " type="audio/mpeg"/>', "<enclosure/>"])
def test_podcast_audio_url_is_none_without_an_https_enclosure(enc):
    feed = FEED.replace('<enclosure url="https://dts.podtrac.com/redirect.mp3/x/a.mp3" type="audio/mpeg" length="1"/>', enc)
    _, items = podcasts.parse_feed(feed, "this_bites", "This Bites")
    assert items[0]["meta"]["audio_url"] is None

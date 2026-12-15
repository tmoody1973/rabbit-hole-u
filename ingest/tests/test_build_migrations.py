import json
from datetime import datetime, timezone

import build_migrations as bm

NOW = datetime(2026, 12, 15, 0, 0, 0, tzinfo=timezone.utc)


def item(i, title="t", source="devpost"):
    return {"id": f"{source}:{i}", "campus_id": "owner", "source": source, "building": "trophy_case",
            "title": title, "summary": None, "url": "https://x", "happened_at": "2026-01-02T00:00:00Z", "meta": {}}


def write(path, rows):
    path.write_text("".join(json.dumps(r) + "\n" for r in rows))


def setup(tmp_path, items):
    norm, derived, mig = tmp_path / "norm", tmp_path / "derived", tmp_path / "mig"
    for d in (norm, mig):
        d.mkdir()
    write(norm / "devpost.jsonl", items)
    (mig / "20261214170000_schema").mkdir()
    (mig / "20261214170000_schema" / "migration.sql").write_text("-- schema\n")
    return norm, derived, mig


def test_quote_escapes_quote_and_backslash():
    assert bm.q("O'Brien") == "'O''Brien'"
    assert bm.q("a\\b'c") == "E'a\\\\b''c'"


def test_title_with_quote_and_backslash_lands_in_sql(tmp_path):
    norm, derived, mig = setup(tmp_path, [item("a", "It's a \\ trap")])
    [name] = bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)
    sql = (mig / name / "migration.sql").read_text()
    assert "E'It''s a \\\\ trap'" in sql
    # Netlify's docs are silent on whether the runner wraps files in a transaction; match the schema migrations: none.
    assert "begin;" not in sql and "commit;" not in sql
    assert "insert into campus_migrations (name, campus_id, items_added) values" in sql


def test_identical_input_writes_nothing(tmp_path):
    norm, derived, mig = setup(tmp_path, [item("a"), item("b")])
    assert len(bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)) == 1
    before = sorted(p.name for p in mig.iterdir())
    assert bm.build(norm, derived, mig, now=NOW, log=lambda *_: None) == []
    assert sorted(p.name for p in mig.iterdir()) == before


def test_changed_source_adds_folder_counting_only_new_items(tmp_path):
    norm, derived, mig = setup(tmp_path, [item("a")])
    bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)
    write(norm / "devpost.jsonl", [item("a"), item("b")])
    [name] = bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)
    assert "values ('" + name + "', 'owner', 1);" in (mig / name / "migration.sql").read_text().replace("E'", "'")
    write(norm / "youtube.jsonl", [item("v", source="youtube")])
    assert [n.split("_", 1)[1] for n in bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)] == ["owner-youtube"]


def test_timestamps_follow_existing_folders(tmp_path):
    norm, derived, mig = setup(tmp_path, [item("a")])
    [name] = bm.build(norm, derived, mig, now=datetime(2020, 1, 1, tzinfo=timezone.utc), log=lambda *_: None)
    assert name[:14] > "20261214170000"


def test_large_source_splits_into_numbered_parts(tmp_path):
    norm, derived, mig = setup(tmp_path, [item(i) for i in range(20)])
    names = bm.build(norm, derived, mig, now=NOW, max_bytes=1500, log=lambda *_: None)
    assert len(names) > 1 and names[0].endswith("owner-devpost-p1")
    assert all((mig / n / "migration.sql").stat().st_size < 3000 for n in names)
    assert len(set(n[:14] for n in names)) == len(names)


def test_mixcloud_episode_source_is_picked_up_without_registration(tmp_path):
    norm, derived, mig = setup(tmp_path, [item("a")])
    write(norm / "mixcloud_episode.jsonl", [item("m", source="mixcloud_episode")])
    names = bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)
    assert any(n.endswith("_owner-mixcloud_episode") for n in names)


def test_audible_stats_ride_in_a_derived_prose_row(tmp_path):
    norm, derived, mig = setup(tmp_path, [item("a")])
    derived.mkdir()
    (norm / "audible_stats.json").write_text(json.dumps(
        {"months": {"2026-03": 0.012, "2026-05": 10.137, "2026-12": 1.387}, "total_hours_2026": 23.51}))
    bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)
    sql = "\n".join((d / "migration.sql").read_text() for d in sorted(mig.iterdir()) if d.name.endswith("owner-derived"))
    row = next(s for s in sql.splitlines() if "owner:audible:stats" in s)
    assert "'audible'" in row and "'stats'" in row
    payload = json.loads(row.split("'stats', '", 1)[1].split("', NULL", 1)[0])
    assert payload["totalHours"] == 23.5
    assert payload["byMonth"] == [0, 0, 0.012, 0, 10.137, 0, 0, 0, 0, 0, 0, 1.387]


def test_no_stats_file_means_no_audible_row(tmp_path):
    norm, derived, mig = setup(tmp_path, [item("a")])
    derived.mkdir()
    bm.build(norm, derived, mig, now=NOW, log=lambda *_: None)
    assert "owner:audible" not in "".join((d / "migration.sql").read_text() for d in mig.iterdir())

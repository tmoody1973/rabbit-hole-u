import common


def test_chunk_passages_size_and_overlap():
    words = [f"w{i}" for i in range(1000)]
    ps = common.chunk_passages(" ".join(words))
    assert all(len(p.split()) <= 300 for p in ps)
    assert len(ps) == 4
    for a, b in zip(ps, ps[1:]):
        assert a.split()[-40:] == b.split()[:40]
    assert ps[-1].split()[-1] == "w999"


def test_chunk_passages_short_and_empty():
    assert common.chunk_passages("") == []
    assert common.chunk_passages("a b c") == ["a b c"]


def test_make_item_id_stable_and_owner():
    a = common.make_item("github_repo", "x/y", "workshop", "t", "u", "2026-01-02T00:00:00Z")
    b = common.make_item("github_repo", "x/y", "workshop", "t2", "u", "2026-01-03T00:00:00Z")
    assert a["id"] == b["id"] == "github_repo:x/y"
    assert a["campus_id"] == "owner" and a["meta"] == {}


def test_era_filter():
    assert common.era("2026-03-01T00:00:00Z") == "2026"
    assert common.era("2025-09-01T00:00:00Z") == "pre_2026"
    assert common.era("2025-08-31T23:59:59Z") is None
    assert common.era("2024-01-01T00:00:00Z") is None


def test_write_jsonl_sorted_and_deterministic(tmp_path):
    rows = [{"id": "b", "x": 1}, {"id": "a", "x": 2}]
    p = tmp_path / "o.jsonl"
    common.write_jsonl(p, rows)
    first = p.read_bytes()
    common.write_jsonl(p, list(reversed(rows)))
    assert p.read_bytes() == first
    assert first.decode().splitlines()[0].startswith('{"id": "a"')


def test_report_prints_counts_and_skipped(capsys):
    common.report("src", {"items": 2}, ["vid1 (no transcript)"])
    out = capsys.readouterr().out
    assert "items: 2" in out and "vid1 (no transcript)" in out

import io
import json
import urllib.error

import pytest

import github

REPO = {"full_name": "u/new", "name": "new", "html_url": "h", "fork": False, "description": "d",
        "language": "Python", "stargazers_count": 1, "topics": ["a"],
        "created_at": "2026-02-01T00:00:00Z", "pushed_at": "2026-03-01T00:00:00Z"}


def star(name, at):
    return {"starred_at": at, "repo": {"full_name": name, "html_url": "h", "description": "d",
                                       "language": None, "stargazers_count": 3, "topics": []}}


def test_run_filters_repos_and_stars(monkeypatch, tmp_path):
    repos = [REPO,
             {**REPO, "full_name": "u/old", "created_at": "2024-01-01T00:00:00Z", "pushed_at": "2025-01-01T00:00:00Z"},
             {**REPO, "full_name": "u/oldpushed", "created_at": "2024-01-01T00:00:00Z", "pushed_at": "2026-05-01T00:00:00Z"},
             {**REPO, "full_name": "u/fork", "fork": True}]
    monkeypatch.setattr(github, "fetch_repos", lambda: repos)
    monkeypatch.setattr(github, "fetch_readme", lambda n: "word " * 400 if n == "u/new" else None)
    monkeypatch.setattr(github, "fetch_stars", lambda: [
        star("a/b", "2026-06-01T00:00:00Z"), star("c/d", "2025-10-01T00:00:00Z"), star("e/f", "2025-01-01T00:00:00Z")])
    github.run(tmp_path)
    rows = lambda n: [json.loads(l) for l in (tmp_path / n).read_text().splitlines()]
    ids = {i["id"]: i for i in rows("github_repo.jsonl")}
    assert set(ids) == {"github_repo:u/new", "github_repo:u/oldpushed"}
    assert ids["github_repo:u/oldpushed"]["happened_at"] == "2026-05-01T00:00:00Z"
    assert len([p for p in rows("github_repo.passages.jsonl") if p["item_id"] == "github_repo:u/new"]) == 2
    stars = {i["id"]: i for i in rows("github_star.jsonl")}
    assert set(stars) == {"github_star:a/b", "github_star:c/d"}
    assert stars["github_star:c/d"]["meta"]["pre_2026"] is True and stars["github_star:a/b"]["building"] == "library"


def _http(code):
    return urllib.error.HTTPError("u", code, "m", {}, io.BytesIO(b""))


def _raiser(exc):
    def f(*a, **k):
        raise exc
    return f


def test_fetch_readme_404_is_none_others_raise(monkeypatch):
    monkeypatch.setattr(github.common, "http_get", _raiser(_http(404)))
    assert github.fetch_readme("u/x") is None
    for exc in (_http(500), _http(403), TimeoutError()):
        monkeypatch.setattr(github.common, "http_get", _raiser(exc))
        with pytest.raises(type(exc)):
            github.fetch_readme("u/x")


def test_missing_readme_gives_description_only(monkeypatch, tmp_path):
    monkeypatch.setattr(github, "fetch_repos", lambda: [REPO])
    monkeypatch.setattr(github, "fetch_readme", lambda n: None)
    monkeypatch.setattr(github, "fetch_stars", lambda: [])
    github.run(tmp_path)
    ps = [json.loads(l) for l in (tmp_path / "github_repo.passages.jsonl").read_text().splitlines()]
    assert len(ps) == 1 and "new" in ps[0]["body"]

"""GitHub repos (workshop) and stars (library) -> items + passages."""
import json
import re
import urllib.error

import common

SOURCE_REPO, SOURCE_STAR = "github_repo", "github_star"
USER = "tmoody1973"
API = "https://api.github.com"
STAR_ACCEPT = "application/vnd.github.star+json"


def _headers(accept="application/vnd.github+json"):
    return {"Authorization": f"Bearer {common.github_token()}", "Accept": accept}


def _paginate(url, accept="application/vnd.github+json"):
    rows = []
    while url:
        body, hdrs = common.http_get(url, _headers(accept))
        rows += json.loads(body)
        m = re.search(r'<([^>]+)>;\s*rel="next"', hdrs.get("Link", ""))
        url = m.group(1) if m else None
    return rows


def fetch_repos():
    # public repos only: private ones must not leak onto a shareable campus
    return _paginate(f"{API}/user/repos?affiliation=owner&visibility=public&per_page=100")


def fetch_readme(full_name):
    try:
        body, _ = common.http_get(f"{API}/repos/{full_name}/readme", _headers("application/vnd.github.raw+json"))
        return body
    except urllib.error.HTTPError as e:
        if e.code == 404:  # no README; anything else (429, 5xx, timeout) must fail the run
            return None
        raise


def fetch_stars():
    return _paginate(f"{API}/users/{USER}/starred?per_page=100", STAR_ACCEPT)


def run(out_dir=common.OUT_DIR):
    skipped, items, passages = [], [], []
    repos = fetch_repos()
    counts = {"repos_seen": len(repos), "repos": 0, "forks_skipped": 0, "not_2026": 0, "stars_seen": 0, "stars": 0}
    for r in repos:
        if r.get("fork"):
            counts["forks_skipped"] += 1
            continue
        created, pushed = r["created_at"], r["pushed_at"] or r["created_at"]
        if common.era(created) != "2026" and common.era(pushed) != "2026":
            counts["not_2026"] += 1
            continue
        happened = created if common.era(created) == "2026" else pushed
        item = common.make_item(
            SOURCE_REPO, r["full_name"], "workshop", r["name"], r["html_url"], happened,
            summary=r.get("description"),
            meta={"language": r.get("language"), "stars": r["stargazers_count"],
                  "topics": r.get("topics", []), "created_at": created, "pushed_at": pushed})
        items.append(item)
        readme = fetch_readme(r["full_name"])
        texts = common.chunk_passages(readme) if readme else []
        if not texts:
            skipped.append(f"{r['full_name']}: no README (description passage only)")
            texts = [f"{r['name']}\n\n{r.get('description') or ''}".strip()]
        passages += [{"item_id": item["id"], "position": i, "body": t} for i, t in enumerate(texts)]
        counts["repos"] += 1

    star_items, star_passages = [], []
    stars = fetch_stars()
    counts["stars_seen"] = len(stars)
    for s in stars:
        r, at = s["repo"], s["starred_at"]
        e = common.era(at)
        if e is None:
            continue
        # no stargazer count: it drifts hourly and would break byte-identical reruns
        meta = {"language": r.get("language"), "topics": r.get("topics", [])}
        if e == "pre_2026":
            meta["pre_2026"] = True
        item = common.make_item(SOURCE_STAR, r["full_name"], "library", r["full_name"], r["html_url"], at,
                                summary=r.get("description"), meta=meta)
        star_items.append(item)
        body = f"{r['full_name']}: {r.get('description') or ''} {' '.join(r.get('topics', []))}".strip()
        star_passages.append({"item_id": item["id"], "position": 0, "body": body})
    counts["stars"] = len(star_items)
    counts["stars_in_2026"] = sum(1 for i in star_items if not i["meta"].get("pre_2026"))

    common.write_jsonl(out_dir / f"{SOURCE_REPO}.jsonl", items)
    common.write_jsonl(out_dir / f"{SOURCE_REPO}.passages.jsonl", passages)
    common.write_jsonl(out_dir / f"{SOURCE_STAR}.jsonl", star_items)
    common.write_jsonl(out_dir / f"{SOURCE_STAR}.passages.jsonl", star_passages)
    common.report("github", counts, skipped)


if __name__ == "__main__":
    run()

"""Devpost portfolio -> trophy_case items + write-up passages."""
import time
from datetime import datetime, timezone

import requests
from bs4 import BeautifulSoup

import common

SOURCE = "devpost"
PORTFOLIO = "https://devpost.com/Tarikmoody"
UA = {"User-Agent": "Mozilla/5.0 (rabbit-hole-ingest)"}


def get_html(url):
    r = requests.get(url, headers=UA, timeout=30)
    r.raise_for_status()
    return r.text


def project_links(html):
    soup = BeautifulSoup(html, "html.parser")
    return [a["href"] for a in soup.select("div.gallery-item a.link-to-software")]


def parse_project(html, url):
    """-> dict(title, happened_at, hackathon, built_with, winner, prizes, text) ; happened_at None if absent."""
    s = BeautifulSoup(html, "html.parser")
    # submission date = the project's own update post (article.software-update), earliest one;
    # <time> tags elsewhere (comments etc.) are ignored. Checked on rhythm-lab-selector and hakivo.
    times = sorted(t["datetime"] for t in s.select("article.software-update time[datetime]"))
    happened = None
    if times:
        happened = datetime.fromisoformat(times[0]).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    box = s.select_one(".software-list-content")
    hackathon = box.select_one("p a").get_text(strip=True) if box and box.select_one("p a") else None
    prizes = []
    if box:
        for li in box.select("li"):
            if li.select_one(".winner"):
                li.select_one(".winner").extract()
                prizes.append(li.get_text(" ", strip=True))
    body = s.select_one("#app-details-left")
    return {
        "title": s.select_one("#app-title").get_text(strip=True),
        "happened_at": happened,
        "hackathon": hackathon,
        "built_with": sorted({t.get_text(strip=True) for t in s.select("#built-with .cp-tag")}),
        "winner": bool(prizes),
        "prizes": prizes,
        "tagline": tag.get_text(strip=True) if (tag := s.select_one("#app-title + p.large")) else None,
        "text": body.get_text("\n", strip=True) if body else "",
    }


def run(out_dir=common.OUT_DIR):
    links, page = [], 1
    while True:
        found = [l for l in project_links(get_html(f"{PORTFOLIO}?page={page}")) if l not in links]
        if not found:
            break
        links += found
        page += 1
    counts, skipped, items, passages = {"projects_seen": len(links)}, [], [], []
    for url in links:
        time.sleep(0.5)
        p = parse_project(get_html(url), url)
        if common.era(p["happened_at"]) != "2026":
            skipped.append(f"{url}: not 2026 ({p['happened_at']})")
            continue
        slug = url.rstrip("/").rsplit("/", 1)[-1]
        item = common.make_item(
            SOURCE, slug, "trophy_case", p["title"], url, p["happened_at"], summary=p["tagline"],
            meta={"hackathon": p["hackathon"], "built_with": p["built_with"],
                  "winner": p["winner"], "prizes": p["prizes"]})
        items.append(item)
        texts = common.chunk_passages(p["text"]) or [p["title"]]
        passages += [{"item_id": item["id"], "position": i, "body": t} for i, t in enumerate(texts)]
    counts.update(items=len(items), passages=len(passages), winners=sum(i["meta"]["winner"] for i in items))
    common.write_jsonl(out_dir / f"{SOURCE}.jsonl", items)
    common.write_jsonl(out_dir / f"{SOURCE}.passages.jsonl", passages)
    common.report(SOURCE, counts, skipped)


if __name__ == "__main__":
    run()

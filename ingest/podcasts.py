"""Tarik's own podcasts from public RSS -> own_podcast items (station).

Feed URLs came from the iTunes Search API `feedUrl`; the show is only accepted when the feed's
itunes:author names Radio Milwaukee / 88Nine / Tarik Moody.
Rhythm Lab Radio has no podcast feed in the iTunes directory, so it is not listed here.
"""
import html
import re
import xml.etree.ElementTree as ET
from datetime import timezone
from email.utils import parsedate_to_datetime

import common

SOURCE = "own_podcast"
ITUNES = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"
FEEDS = {"this_bites": ("This Bites", "https://publicfeeds.net/f/13397/this-bites")}
OWNERS = ("radio milwaukee", "88nine", "tarik moody")


def check_author(author, show):
    if not any(o in (author or "").lower() for o in OWNERS):
        raise ValueError(f"{show}: feed author {author!r} is not Radio Milwaukee/88Nine/Tarik Moody")


def _text(el, tag):
    found = el.find(tag)
    return (found.text or "").strip() if found is not None else ""


def _plain(markup):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", markup))).strip()


def _enclosure(it):
    """The episode's direct audio file (RSS <enclosure>), or None; the station player plays it in the page (M3)."""
    enc = it.find("enclosure")
    url = (enc.get("url") or "").strip() if enc is not None else ""
    return url if url.startswith("https://") else None


def parse_feed(xml_text, slug, show):
    """-> (channel author, 2026 items)."""
    channel = ET.fromstring(xml_text).find("channel")
    items = []
    for it in channel.findall("item"):
        dt = parsedate_to_datetime(_text(it, "pubDate"))
        if dt.tzinfo is None:  # "-0000" means UTC with no zone info; astimezone would assume local time
            dt = dt.replace(tzinfo=timezone.utc)
        at = dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if common.era(at) != "2026":
            continue
        items.append(common.make_item(
            SOURCE, f"{slug}:{_text(it, 'guid')}", "station", _text(it, "title"), _text(it, "link"), at,
            summary=_plain(_text(it, "description")),
            meta={"show": show, "duration": _text(it, f"{ITUNES}duration") or None, "audio_url": _enclosure(it)}))
    return _text(channel, f"{ITUNES}author"), items


def run(out_dir=common.OUT_DIR, feeds=FEEDS):
    items, skipped, counts = [], [], {}
    for slug, (show, url) in feeds.items():
        author, got = parse_feed(common.http_get(url)[0], slug, show)
        try:
            check_author(author, show)
        except ValueError as e:
            skipped.append(str(e))
            continue
        items += got
        counts[f"{slug}_2026_episodes"] = len(got)
    common.write_jsonl(out_dir / f"{SOURCE}.jsonl", items)
    common.report(SOURCE, counts, skipped + ["Rhythm Lab Radio: no podcast feed found in the iTunes directory"])


if __name__ == "__main__":
    run()

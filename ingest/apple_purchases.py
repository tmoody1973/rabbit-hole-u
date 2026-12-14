"""Apple music purchases (saved page scrape, month precision) -> station items.

Price, order id and account never reach the output; subscription rows are dropped.
"""
import hashlib
import json
import re
from collections import Counter

import common

SOURCE = "apple_purchase"
SAVED = common.ROOT / "ingest" / "out" / "apple_work_purchases_2026.json"
MONTHS = {m: i for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(), 1)}
# a subscription row's "by" is "Renews Jan 6, 2027" or "Nov 6, 2026 - Dec 6, 2026"
SUBSCRIPTION = re.compile(r"^(Renews\b|[A-Z][a-z]{2} \d{1,2}, \d{4} - )")


def normalize(rows):
    """-> (items, subscriptions_dropped). Dates are first-of-month: the page gives month only."""
    items, seen, dropped = [], Counter(), 0
    for r in rows:
        if SUBSCRIPTION.match(r["by"]):
            dropped += 1
            continue
        month = MONTHS[r["mon"].upper()]
        date = f"{r['year']}-{month:02d}-01"
        key = hashlib.sha1(f"{date}|{r['name']}|{r['by']}".encode()).hexdigest()[:10]
        seen[key] += 1  # the same song bought twice in a month keeps two ids
        items.append(common.make_item(
            SOURCE, f"{key}-{seen[key]}", "station", r["name"], common.apple_search_url(r["by"], r["name"]), f"{date}T00:00:00Z",
            meta={"artist": r["by"], "purchase_date": date, "date_precision": "month"}))
    return items, dropped


def run(out_dir=common.OUT_DIR, saved=SAVED):
    items, dropped = normalize(json.loads(saved.read_text()))
    items = [i for i in items if common.era(i["happened_at"]) == "2026"]
    common.write_jsonl(out_dir / f"{SOURCE}.jsonl", items)
    common.report(SOURCE, {"items": len(items), "subscription_rows_dropped": dropped},
                  ["exact purchase dates not re-read (needs signed-in browser): month precision"])


if __name__ == "__main__":
    run()

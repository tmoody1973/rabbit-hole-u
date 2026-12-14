"""Audible library (library building) + 2026 listening stats, via audible-cli.

Falls back to the saved exports in ingest/out/ if the CLI fails.
"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import common

SOURCE = "audible"
OUT = common.ROOT / "ingest" / "out"
CLI = shutil.which("audible") or str(Path(sys.executable).parent / "audible")
API_GROUPS = "product_desc,customer_rights,origin_asin,relationships"


def _cli(*args):
    r = subprocess.run([CLI, *args], capture_output=True, text=True, timeout=300)
    if r.returncode != 0:
        raise RuntimeError(f"audible {' '.join(args[:2])} failed: {r.stderr.strip()[:200]}")
    return r.stdout


def fetch_library():
    with tempfile.TemporaryDirectory() as d:
        out = Path(d) / "lib.json"
        _cli("library", "export", "--format", "json", "-o", str(out))
        return json.loads(out.read_text())


def fetch_borrowed():
    """asin -> True when it came with a membership (Plus catalog) rather than a purchase."""
    body = _cli("api", "1.0/library", "-p", "num_results=1000", "-p", f"response_groups={API_GROUPS}")
    return {i["asin"]: bool(i.get("is_ayce") or i.get("benefit_id")) for i in json.loads(body)["items"]}


def fetch_stats():
    return json.loads(_cli("api", "1.0/stats/aggregates", "-p", "monthly_listening_interval_duration=12",
                           "-p", "monthly_listening_interval_start_date=2026-01", "-p", "store=Audible",
                           "-p", "response_groups=total_listening_stats"))


def normalize(rows, borrowed=None):
    items = []
    for r in rows:
        at = r["date_added"]
        if common.era(at) != "2026":
            continue
        items.append(common.make_item(
            SOURCE, r["asin"], "library", r["title"], f"https://www.audible.com/pd/{r['asin']}", at,
            summary=r.get("subtitle") or None,
            meta={"authors": r.get("authors"), "narrators": r.get("narrators"), "runtime_min": r.get("runtime_length_min"),
                  "genre": r.get("genres"), "borrowed": (borrowed or {}).get(r["asin"]),
                  "cover_url": r.get("cover_url"), "percent_complete": r.get("percent_complete"),
                  "is_finished": r.get("is_finished")}))
    return items


def month_hours(stats):
    """{'2026-03': hours, ...} plus the 2026 total."""
    months = {m["interval_identifier"]: round(m["aggregated_sum"] / 3_600_000, 3)
              for m in stats["aggregated_monthly_listening_stats"] if m["interval_identifier"].startswith("2026-")}
    return {"months": months, "total_hours_2026": round(sum(months.values()), 2)}


def run(out_dir=common.OUT_DIR, saved_dir=OUT):
    skipped = []
    try:
        rows, borrowed, stats = fetch_library(), fetch_borrowed(), fetch_stats()
    except (RuntimeError, OSError, subprocess.SubprocessError, ValueError, KeyError) as e:
        skipped.append(f"live audible-cli failed ({e}); used saved exports, borrowed flag unknown")
        rows = json.loads((saved_dir / "audible_all.json").read_text())
        borrowed, stats = None, json.loads((saved_dir / "audible_stats_2026.json").read_text())
    items = normalize(rows, borrowed)
    hours = month_hours(stats)
    common.write_jsonl(out_dir / f"{SOURCE}.jsonl", items)
    (out_dir / "audible_stats.json").write_text(json.dumps(hours, indent=2, sort_keys=True) + "\n")
    common.report(SOURCE, {"library_rows": len(rows), "items_2026": len(items),
                           "listening_hours_2026": hours["total_hours_2026"]}, skipped)


if __name__ == "__main__":
    run()

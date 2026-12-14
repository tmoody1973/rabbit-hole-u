"""Turn normalized and derived owner data into immutable Netlify Database migrations.

One folder per source per run: netlify/database/migrations/<UTC timestamp>_owner-<source>/migration.sql
(plus _owner-derived for courses, reading lists, PA lines, prose, committee, receipts).
Existing folders are never edited. A rerun whose data hashes match the latest folder for a
source writes nothing for it. Run: .venv/bin/python ingest/build_migrations.py
"""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

OWNER = "owner"
ROOT = Path(__file__).resolve().parent.parent
MAX_BYTES = 4_500_000  # migration files stay under 5 MB
FOLDER_RE = re.compile(r"^(\d{14})_owner-(.+?)(?:-p(\d+))?$")
ID_RE = re.compile(r"^insert into items \(.*?\) values \(E?'((?:[^']|'')*)'", re.M)
HASH_RE = re.compile(r"^-- owner-data sha256=([0-9a-f]{64})", re.M)


# --- SQL literals -----------------------------------------------------------

def q(s):
    """Quoted string literal. Backslashes force an E'' string so the result never depends on server settings."""
    t = s.replace("\x00", "").replace("'", "''")
    return "E'" + t.replace("\\", "\\\\") + "'" if "\\" in t else "'" + t + "'"


def lit(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    return q(v)


def jsonb(v):
    return q(json.dumps(v, sort_keys=True, ensure_ascii=False, separators=(",", ":")).replace("\\u0000", "")) + "::jsonb"


def arr(xs):
    return "array[" + ", ".join(q(x) for x in xs) + "]::text[]" if xs else "'{}'::text[]"


def insert(table, row, key=None, keep=False):
    """row maps column -> SQL literal. With key, an upsert on that column; with keep too, an existing row wins."""
    sql = f"insert into {table} ({', '.join(row)}) values ({', '.join(row.values())})"
    if key and keep:
        sql += f" on conflict ({key}) do nothing"
    elif key:
        sets = ", ".join(f"{c} = excluded.{c}" for c in row if c != key)
        sql += f" on conflict ({key}) do update set {sets}"
    return sql + ";"


# --- inputs -----------------------------------------------------------------

def read_jsonl(path):
    if not path.exists():
        return None
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def enrichment(derived):
    """Per-item extras folded into items.meta (the design keeps topics and preview url there)."""
    extra = {}

    def put(item_id, key, value):
        extra.setdefault(item_id, {})[key] = value

    for r in read_jsonl(derived / "topics.jsonl") or []:
        put(r["item_id"], "topics", r["tags"])
    for r in read_jsonl(derived / "music_matches.jsonl") or []:
        put(r["item_id"], "music", {k: v for k, v in r.items() if k != "item_id"})
    for r in read_jsonl(derived / "shelves.jsonl") or []:
        for i in r["ids"]:
            put(i, "shelf", r["shelf"])
    for r in read_jsonl(derived / "pairs.jsonl") or []:
        put(r["purchase_id"], "pair", {k: v for k, v in r.items() if k != "purchase_id"})
    for r in read_jsonl(derived / "countdown_scores.jsonl") or []:
        put(r["id"], "countdown", {"rank": r["rank"], "score": r["score"]})
    return extra


# --- statements -------------------------------------------------------------

def source_statements(source, items, passages, airplays, extra):
    stmts = []
    for it in items:
        meta = {**it.get("meta", {}), **extra.get(it["id"], {})}
        stmts.append(insert("items", {
            "id": q(it["id"]), "campus_id": q(it.get("campus_id", OWNER)), "source": q(it["source"]),
            "building": q(it["building"]), "title": q(it["title"]), "summary": lit(it.get("summary")),
            "url": q(it["url"]), "happened_at": q(it["happened_at"]), "meta": jsonb(meta),
        }, key="id"))
    if passages is not None:
        # passages have no natural key: replace the source's passages wholesale
        stmts.append(f"delete from passages where campus_id = {q(OWNER)} and item_id in "
                     f"(select id from items where campus_id = {q(OWNER)} and source = {q(source)});")
        for p in passages:
            tags = extra.get(p["item_id"], {}).get("topics")
            stmts.append(insert("passages", {
                "item_id": q(p["item_id"]), "campus_id": q(OWNER), "position": lit(p["position"]),
                "body": q(p["body"]), "topics": arr(tags) if tags else "NULL",
            }))
    if airplays is not None:
        stmts.append("delete from airplays;")
        for a in airplays:
            stmts.append(insert("airplays", {
                "show_id": q(a["show_id"]), "show_date": q(a["date"]), "show_title": q(a["show_title"]),
                "theme": lit(a.get("theme")), "is_special": lit(a.get("is_special", False)),
                "hour": lit(a.get("hour")), "position": lit(a.get("position")), "track_item_id": q(a["track_item_id"]),
            }))
    return stmts


def audible_stats(norm):
    """ingest/audible.py's audible_stats.json -> the campus payload's `audible` shape, or None."""
    f = norm / "audible_stats.json" if norm else None
    if not f or not f.exists():
        return None
    s = json.loads(f.read_text())
    return {"totalHours": round(s["total_hours_2026"], 1),
            "byMonth": [s["months"].get(f"2026-{m:02d}", 0) for m in range(1, 13)]}

def derived_statements(derived, norm=None):
    stmts = []
    # receipts are not deleted: /api/ask books owner receipts at runtime and cached pages point at them
    for t in ("courses", "reading_lists", "pa_lines", "prose", "committee"):
        stmts.append(f"delete from {t} where campus_id = {q(OWNER)};")

    for c in read_jsonl(derived / "courses.jsonl") or []:
        stmts.append(insert("courses", {
            "id": q(f"{OWNER}:{c['code']}"), "campus_id": q(OWNER), "code": q(c["code"]), "title": q(c["title"]),
            "blurb": lit(c.get("blurb")), "item_ids": arr(c["item_ids"]), "credits": lit(c["credits"]),
        }, key="id"))

    for r in read_jsonl(derived / "reading_lists.jsonl") or []:
        n = len(r["item_ids"])
        for i, src in enumerate(r["item_ids"]):  # derive keeps model rank order; score = rank-descending 1.0 .. 1/n
            stmts.append(insert("reading_lists", {
                "project_item_id": q(r["repo_id"]), "source_item_id": q(src), "campus_id": q(OWNER),
                "score": lit(round((n - i) / n, 4)),
            }, key="project_item_id, source_item_id"))

    for p in read_jsonl(derived / "pa_lines.jsonl") or []:
        cites = [*p.get("cites", []), *({"itemId": i} for i in p.get("item_ids", []))]
        stmts.append(insert("pa_lines", {
            "id": q(f"{OWNER}:{p['building']}:{p['position']}"), "campus_id": q(OWNER), "building": q(p["building"]),
            "text": q(p["text"]), "cites": jsonb(cites), "score": lit(p.get("score")),
        }, key="id"))

    ranked = {s["rank"]: s["id"] for s in read_jsonl(derived / "countdown_scores.jsonl") or []}
    for p in read_jsonl(derived / "prose.jsonl") or []:
        m = re.fullmatch(r"rank-(\d+)", p["key"])
        ref = ranked.get(int(m.group(1))) if p["kind"] == "countdown" and m else p["key"]
        stmts.append(insert("prose", {
            "id": q(f"{OWNER}:{p['kind']}:{p['key']}"), "campus_id": q(OWNER), "kind": q(p["kind"]),
            "ref": lit(ref), "text": q(p["text"]), "score": lit(p.get("score")),
        }, key="id"))

    stats = audible_stats(norm)
    if stats:  # listening stats have no table either: prose kind 'audible', text is the JSON the payload serves
        stmts.append(insert("prose", {
            "id": q(f"{OWNER}:audible:stats"), "campus_id": q(OWNER), "kind": q("audible"), "ref": q("stats"),
            "text": q(json.dumps(stats, separators=(",", ":"))), "score": "NULL",
        }, key="id"))

    receipts = read_jsonl(derived / "receipts.jsonl") or []
    rid = {}
    for n, r in enumerate(receipts, 1):
        rid[(r["purpose"], r["model"], r["tokensIn"], r["tokensOut"], r["ms"], r["costUsd"])] = n
        stmts.append(insert("receipts", {
            "id": lit(n), "campus_id": q(r.get("campusId", OWNER)), "purpose": q(r["purpose"]),
            "provider": q(r["provider"]), "model": q(r["model"]), "tokens_in": lit(r["tokensIn"]),
            "tokens_out": lit(r["tokensOut"]), "ms": lit(r["ms"]), "cost_usd": lit(r["costUsd"]),
        }, key="id", keep=True))
    if receipts:
        stmts.append("select setval(pg_get_serial_sequence('receipts', 'id'), (select max(id) from receipts));")

    for c in read_jsonl(derived / "committee.jsonl") or []:
        for s in c["seats"]:
            r = s.get("receipt") or {}
            link = rid.get((r.get("purpose"), r.get("model"), r.get("tokensIn"), r.get("tokensOut"), r.get("ms"), r.get("costUsd")))
            stmts.append(insert("committee", {
                "campus_id": q(c["campus_id"]), "seat": q(s["seat"]), "provider": q(s["provider"]),
                "model": q(s["model"]), "report": q(s["report"]), "vote": q(s["vote"]), "receipt_id": lit(link),
            }))
        for k in ("title", "citation"):  # the degree has no table of its own: it rides in prose
            stmts.append(insert("prose", {
                "id": q(f"{OWNER}:degree:{k}"), "campus_id": q(c["campus_id"]), "kind": q("degree"),
                "ref": q(k), "text": q(c["degree"][k]), "score": "NULL",
            }, key="id"))
    return stmts


# --- folders ----------------------------------------------------------------

def scan(mig):
    """Existing owner folders: per source the latest hash and every item id already written; plus the newest timestamp."""
    sources, newest = {}, 0
    for d in sorted(p for p in mig.iterdir() if p.is_dir()):
        newest = max(newest, int(d.name[:14])) if d.name[:14].isdigit() else newest
        m = FOLDER_RE.match(d.name)
        if not m:
            continue
        sql = (d / "migration.sql").read_text()
        h = HASH_RE.search(sql)
        s = sources.setdefault(m.group(2), {"hash": None, "ids": set()})
        s["hash"] = h.group(1) if h else None  # folders sort by timestamp, so the last one wins
        s["ids"] |= {i.replace("''", "'").replace("\\\\", "\\") for i in ID_RE.findall(sql)}
    return sources, newest


def split(stmts, max_bytes):
    parts, cur, size = [], [], 0
    for s in stmts:
        n = len(s.encode()) + 1
        if cur and size + n > max_bytes:
            parts.append(cur)
            cur, size = [], 0
        cur.append(s)
        size += n
    return [*parts, cur] if cur else []


def write_source(mig, ts, source, stmts, digest, state, max_bytes):
    """Write one source as one or more folders; returns (names, next timestamp)."""
    parts = split(stmts, max_bytes)
    seen = set(state.get(source, {}).get("ids", ()))
    names = []
    for i, part in enumerate(parts, 1):
        name = f"{ts:014d}_owner-{source}" + (f"-p{i}" if len(parts) > 1 else "")
        ids = [m.replace("''", "'").replace("\\\\", "\\") for s in part for m in ID_RE.findall(s)]
        added = len(set(ids) - seen)
        seen |= set(ids)
        label = name.split("_", 1)[1]
        body = "\n".join([
            f"-- owner-data sha256={digest}",
            f"-- {label}: {len(part)} statements",
            *part,
            f"insert into campus_migrations (name, campus_id, items_added) values ({q(name)}, {q(OWNER)}, {added});",
            ""])
        d = mig / name
        d.mkdir()
        (d / "migration.sql").write_text(body)
        names.append(name)
        ts += 1
    return names, ts


def build(norm, derived, mig, now=None, max_bytes=MAX_BYTES, log=print):
    state, newest = scan(mig)
    now = now or datetime.now(timezone.utc)
    ts = max(int(now.strftime("%Y%m%d%H%M%S")), newest + 1)
    extra = enrichment(derived)
    plans = []
    for path in sorted(norm.glob("*.jsonl")):
        if path.stem == "airplays" or path.stem.endswith(".passages"):
            continue
        source = path.stem
        stmts = source_statements(
            source, read_jsonl(path), read_jsonl(norm / f"{source}.passages.jsonl"),
            read_jsonl(norm / "airplays.jsonl") if source == "rhythm_lab" else None, extra)
        plans.append((source, stmts))
    for want in ("youtube", "spotify"):
        if not any(s == want or s.startswith(want + "_") for s, _ in plans):
            log(f"skip {want}: no {want}*.jsonl in {norm}")
    if derived.exists():
        plans.append(("derived", derived_statements(derived, norm)))
    else:
        log(f"skip derived: {derived} not found")

    created = []
    for source, stmts in plans:
        digest = hashlib.sha256("\n".join(stmts).encode()).hexdigest()
        if state.get(source, {}).get("hash") == digest:
            log(f"unchanged {source}")
            continue
        names, ts = write_source(mig, ts, source, stmts, digest, state, max_bytes)
        created += names
        log(f"wrote {', '.join(names)}")
    return created


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--norm", type=Path, default=ROOT / "ingest/out/norm")
    ap.add_argument("--derived", type=Path, default=ROOT / "ingest/out/derived")
    ap.add_argument("--migrations", type=Path, default=ROOT / "netlify/database/migrations")
    a = ap.parse_args(argv)
    if not a.norm.is_dir():
        sys.exit(f"no normalized data at {a.norm}")
    created = build(a.norm, a.derived, a.migrations)
    print(f"{len(created)} new migration folder(s)")


if __name__ == "__main__":
    main()

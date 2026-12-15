"""Corrective migration: replace the owner countdown with the top ten new 2026 releases.

Reads ingest/countdown_new.ts outputs and writes ONE new folder (never touches existing ones).
DML only, campus 'owner' only: items.meta.countdown (where the payload reads rank and score),
prose kind='countdown' rows, and receipts for the model calls that wrote the lines.
Run: .venv/bin/python ingest/countdown_migration.py
"""
import hashlib
import json
import sys

from build_migrations import OWNER, ROOT, insert, lit, q, read_jsonl

NAME = "20261215050000_owner-countdown-new-releases"
DERIVED = ROOT / "ingest/out/derived"
MIG = ROOT / "netlify/database/migrations"


def guard(cond, msg):
    """Abort the migration (before or after the writes) when the live data is not what this was built against."""
    return f"do $$ begin if not ({cond}) then raise exception {q(msg)}; end if; end $$;"


def statements(scores, prose, receipts):
    o = q(OWNER)
    ids = ", ".join(q(s["id"]) for s in scores)
    ready = (f"(select count(*) from items where campus_id = {o} and source = 'rhythm_lab' and id in ({ids}) "
             f"and (meta->>'new_in_2026') = 'true' and coalesce(meta->'music'->>'preview_url', '') <> '') = {len(scores)}")
    stmts = [guard(ready, "countdown-new-releases: the ten tracks are not all present, new in 2026 and previewable")]

    # the payload ranks items by meta.countdown: clear every old rank, then stamp the new ten
    stmts.append(f"update items set meta = meta - 'countdown' where campus_id = {o} and meta->'countdown' is not null;")
    for s in scores:
        val = q(json.dumps({"rank": s["rank"], "score": s["score"]}, separators=(",", ":"))) + "::jsonb"
        stmts.append(f"update items set meta = coalesce(meta, '{{}}'::jsonb) || jsonb_build_object('countdown', {val}) "
                     f"where campus_id = {o} and id = {q(s['id'])};")

    stmts.append(f"delete from prose where campus_id = {o} and kind = 'countdown';")
    for p in prose:
        ref = p.get("item_id") or p["key"]  # rank lines key on the track id, as build_migrations does
        stmts.append(insert("prose", {
            "id": q(f"{OWNER}:countdown:{p['key']}"), "campus_id": o, "kind": q("countdown"),
            "ref": q(ref), "text": q(p["text"]), "score": lit(p.get("score")),
        }, key="id"))

    # no explicit ids: live receipts already run past the derived migration's max (runtime /api/ask books them)
    for r in receipts:
        stmts.append(insert("receipts", {
            "campus_id": q(r.get("campusId", OWNER)), "purpose": q(r["purpose"]), "provider": q(r["provider"]),
            "model": q(r["model"]), "tokens_in": lit(r["tokensIn"]), "tokens_out": lit(r["tokensOut"]),
            "ms": lit(r["ms"]), "cost_usd": lit(r["costUsd"]),
        }))

    done = (f"(select count(*) from items where campus_id = {o} and meta->'countdown' is not null) = {len(scores)} "
            f"and (select count(*) from prose where campus_id = {o} and kind = 'countdown') = {len(prose)}")
    stmts.append(guard(done, "countdown-new-releases: unexpected countdown row counts after the update"))
    return stmts


def main():
    scores = read_jsonl(DERIVED / "countdown_scores.new.jsonl")
    prose = read_jsonl(DERIVED / "prose.countdown_new.jsonl")
    receipts = read_jsonl(DERIVED / "receipts.countdown_new.jsonl") or []
    if not scores or len(scores) != 10 or not prose or len(prose) != 12:
        sys.exit("run ingest/countdown_new.ts first (need 10 scores and 12 prose rows)")
    d = MIG / NAME
    if d.exists():
        sys.exit(f"{d} exists; migrations are immutable")
    if max(p.name for p in MIG.iterdir() if p.is_dir()) >= NAME:
        sys.exit(f"{NAME} would not sort last")
    stmts = statements(scores, prose, receipts)
    digest = hashlib.sha256("\n".join(stmts).encode()).hexdigest()
    body = "\n".join([
        f"-- owner-data sha256={digest}",
        f"-- owner-countdown-new-releases: {len(stmts)} statements. Replaces the countdown with the top ten new 2026 releases.",
        *stmts,
        f"insert into campus_migrations (name, campus_id, items_added) values ({q(NAME)}, {q(OWNER)}, 0);",
        ""])
    d.mkdir()
    (d / "migration.sql").write_text(body)
    print(f"wrote {d / 'migration.sql'} ({len(stmts)} statements)")


if __name__ == "__main__":
    main()

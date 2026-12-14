"""Spotify: top tracks/artists (long + medium term), saved tracks, saved episodes.

One-time OAuth with PKCE and a loopback redirect (no client secret needed). The refresh token is
cached in ingest/out/spotify_token.json (gitignored, mode 600) and never printed.
Run:  .venv/bin/python ingest/spotify.py
"""
import base64
import hashlib
import http.server
import json
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from datetime import date

import common

CLIENT_ENV = "SPOTIFY_CLIENT_ID"
REDIRECT_URI = "http://127.0.0.1:8767/callback"  # register exactly this in the Spotify app settings
SCOPES = "user-top-read user-library-read user-read-playback-position"
AUTH, TOKEN, API = "https://accounts.spotify.com/authorize", "https://accounts.spotify.com/api/token", "https://api.spotify.com/v1"
TOKEN_FILE = common.ROOT / "ingest" / "out" / "spotify_token.json"
RANGES = ("long_term", "medium_term")


def challenge(verifier):
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()


def auth_url(client_id, chal, state):
    q = {"response_type": "code", "client_id": client_id, "scope": SCOPES, "redirect_uri": REDIRECT_URI,
         "code_challenge_method": "S256", "code_challenge": chal, "state": state}
    return f"{AUTH}?{urllib.parse.urlencode(q)}"


def save_refresh_token(tok):
    TOKEN_FILE.parent.mkdir(parents=True, exist_ok=True)
    TOKEN_FILE.touch(mode=0o600)
    TOKEN_FILE.write_text(json.dumps({"refresh_token": tok}))
    TOKEN_FILE.chmod(0o600)


def load_refresh_token():
    return json.loads(TOKEN_FILE.read_text())["refresh_token"] if TOKEN_FILE.exists() else None


def _token_request(form):
    req = urllib.request.Request(TOKEN, urllib.parse.urlencode(form).encode(),
                                 {"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


WAIT_SECONDS = 180


def _wait_for_code(state, port=8767, timeout=WAIT_SECONDS):
    """Serve until a request carrying `code` or `error` arrives; stray requests (favicon, scans) get a 404."""
    box = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if "code" not in q and "error" not in q:
                self.send_response(404)
                self.end_headers()
                return
            box["code"], box["state"], box["error"] = (q.get(k, [None])[0] for k in ("code", "state", "error"))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"Spotify connected. You can close this tab.")

        def log_message(self, *a):
            pass

    deadline = time.monotonic() + timeout
    with http.server.HTTPServer(("127.0.0.1", port), Handler) as srv:
        while not box:
            left = deadline - time.monotonic()
            if left <= 0:
                raise RuntimeError(f"Spotify authorization timed out after {timeout}s: no approval received")
            srv.timeout = left
            srv.handle_request()
    if box.get("error") or box.get("state") != state or not box.get("code"):
        raise RuntimeError(f"Spotify authorization failed: {box.get('error') or 'state mismatch'}")
    return box["code"]


def authorize(client_id):
    verifier, state = secrets.token_urlsafe(64), secrets.token_urlsafe(16)
    url = auth_url(client_id, challenge(verifier), state)
    print("Approve access in the browser window that opens (or open this URL):\n" + url, flush=True)
    webbrowser.open(url)
    code = _wait_for_code(state)
    tok = _token_request({"grant_type": "authorization_code", "code": code, "redirect_uri": REDIRECT_URI,
                          "client_id": client_id, "code_verifier": verifier})
    save_refresh_token(tok["refresh_token"])
    return tok["access_token"]


def access_token():
    client_id = common.get_secret(CLIENT_ENV)
    if not client_id:
        raise RuntimeError(f"{CLIENT_ENV} missing from .env.local")
    refresh = load_refresh_token()
    if refresh:
        try:
            tok = _token_request({"grant_type": "refresh_token", "refresh_token": refresh, "client_id": client_id})
            if tok.get("refresh_token"):
                save_refresh_token(tok["refresh_token"])
            return tok["access_token"]
        except urllib.error.HTTPError as e:
            if e.code != 400:  # invalid_grant: token revoked, authorize again; anything else must fail
                raise
    return authorize(client_id)


def _paginate(url, token):
    rows = []
    while url:
        body, _ = common.http_get(url, {"Authorization": f"Bearer {token}"})
        page = json.loads(body)
        rows += page["items"]
        url = page.get("next")
    return rows


def _track_meta(t):
    return {"artist": ", ".join(a["name"] for a in t["artists"]), "album": t["album"]["name"],
            "album_release_date": t["album"].get("release_date"), "uri": t["uri"]}


def _usable_track(t):
    """Null tracks (removed), local files (no id / Spotify URL) cannot be linked to an item."""
    return bool(t) and bool(t.get("id")) and not t.get("is_local") and bool((t.get("external_urls") or {}).get("spotify")) \
        and bool(t.get("artists")) and bool(t.get("album"))


def track_items(top, top_artists, saved, snapshot=None, skipped=None):
    """top / top_artists: {range: [objects in rank order]}; saved: /me/tracks items. Merged by track id."""
    snapshot = snapshot or f"{date.today().isoformat()}T00:00:00Z"  # top lists carry no date: snapshot day
    tracks = {}
    for rng, ts in top.items():
        for rank, t in enumerate(ts, 1):
            if not _usable_track(t):
                _skip(skipped, "top track")
                continue
            e = tracks.setdefault(t["id"], {"t": t, "ranges": {}, "added_at": None})
            e["ranges"][rng] = rank
    for s in saved:
        if common.era(s["added_at"]) is None:
            continue
        if not _usable_track(s.get("track")):
            _skip(skipped, "saved track")
            continue
        e = tracks.setdefault(s["track"]["id"], {"t": s["track"], "ranges": {}, "added_at": None})
        e["added_at"] = s["added_at"]
    items = [common.make_item(
        "spotify_track", tid, "station", f"{e['t']['artists'][0]['name']} - {e['t']['name']}",
        e["t"]["external_urls"]["spotify"], e["added_at"] or snapshot,
        meta={**_track_meta(e["t"]), "top_ranges": e["ranges"], "added_at": e["added_at"],
              "date_basis": "saved" if e["added_at"] else "top_snapshot"}) for tid, e in tracks.items()]
    artists = {}
    for rng, aa in top_artists.items():
        for rank, a in enumerate(aa, 1):
            artists.setdefault(a["id"], {"a": a, "ranges": {}})["ranges"][rng] = rank
    items += [common.make_item(
        "spotify_artist", aid, "station", e["a"]["name"], e["a"]["external_urls"]["spotify"], snapshot,
        meta={"genres": e["a"].get("genres", []), "top_ranges": e["ranges"], "date_basis": "top_snapshot"})
        for aid, e in artists.items()]
    return items


def _skip(skipped, what):
    if skipped is not None:
        skipped[what] = skipped.get(what, 0) + 1


def episode_items(saved, skipped=None):
    usable = []
    for s in saved:
        ep = s.get("episode")
        if ep and ep.get("id") and (ep.get("external_urls") or {}).get("spotify"):
            usable.append(s)
        else:
            _skip(skipped, "saved episode (removed)")
    return [common.make_item(
        "spotify_episode", s["episode"]["id"], "station", s["episode"]["name"], s["episode"]["external_urls"]["spotify"],
        s["added_at"], summary=s["episode"].get("description"),
        meta={"show": (s["episode"].get("show") or {}).get("name"), "release_date": s["episode"].get("release_date"),
              "duration_ms": s["episode"].get("duration_ms"), "added_at": s["added_at"]})
        for s in usable if common.era(s["added_at"]) is not None]


def run(out_dir=common.OUT_DIR):
    tok = access_token()
    top = {r: _paginate(f"{API}/me/top/tracks?time_range={r}&limit=50", tok) for r in RANGES}
    top_artists = {r: _paginate(f"{API}/me/top/artists?time_range={r}&limit=50", tok) for r in RANGES}
    saved = _paginate(f"{API}/me/tracks?limit=50", tok)
    episodes = _paginate(f"{API}/me/episodes?limit=50", tok)
    skipped = {}
    items = track_items(top, top_artists, saved, skipped=skipped)
    eps = episode_items(episodes, skipped=skipped)
    common.write_jsonl(out_dir / "spotify_track.jsonl", items)
    common.write_jsonl(out_dir / "spotify_episode.jsonl", eps)
    common.report("spotify", {"top_tracks": sum(map(len, top.values())), "top_artists": sum(map(len, top_artists.values())),
                              "saved_tracks_seen": len(saved), "track_and_artist_items": len(items),
                              "saved_episodes_seen": len(episodes), "episode_items": len(eps)},
                  [f"{n} unusable {what} (null/local/removed)" for what, n in sorted(skipped.items())])


if __name__ == "__main__":
    try:
        run()
    except RuntimeError as e:
        sys.exit(str(e))

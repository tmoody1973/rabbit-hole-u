# 005 — A visitor campus is reachable by anyone who holds its link

**Decision** — A visitor's campus id (a random `v_` plus 12 hex characters) works as a capability link: whoever has it can open that campus and ask it questions. We keep that on purpose, and hide the visitor's recent questions from everyone but the owner campus.

**Why this came up** — The shared transcript page (`/t/<id>`) now reports which campus it belongs to, so the shared view can load the right campus instead of the owner's. That makes the campus id visible to anyone given a transcript link. The campus endpoint takes only that id, with no sign-in. A reviewer flagged that a transcript link therefore opens the whole visitor campus. Getting this wrong would mean leaking what a visitor typed to the station.

**Options**
- **Keep the id as the link, hide recent questions.** Simple, and sharing a transcript naturally shares the campus. The cost is that anyone with the link can read the campus and spend its ask quota (20 uncached asks a minute) and add rows to its request log.
- **Separate public slug for the transcript.** The transcript link would reveal nothing else. The cost is a new column, a new lookup and a second kind of id to keep in step, for a campus that expires in seven days and holds only public GitHub activity.
- **Sign-in or a secret token per campus.** Strongest. The cost is an account system the design does not have, and it breaks the "share a link" flow the hackathon demo depends on.

**What we chose and why** — Option one. Claude recommended it and the coordinator ruled on it. A visitor campus holds only public GitHub repos and stars, lives for seven days, and the id is 48 random bits. The one private-ish thing the campus exposed was the list of questions the visitor asked, so `/api/campus` returns an empty `requests.last5` for visitor campuses (the per-question counts stay).

**What we gave up** — Anyone who gets the link can use the visitor's ask quota, and can see the aggregate question counts. A leaked link cannot be revoked before the campus expires.

**How we'll know if this was right** — No visitor reports their questions or quota being used by someone else during the judging window. A check: open a visitor campus with only its id and confirm `requests.last5` is empty.

**What actually happened** —

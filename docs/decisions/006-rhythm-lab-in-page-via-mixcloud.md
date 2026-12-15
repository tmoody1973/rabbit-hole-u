# 006: Rhythm Lab Radio plays in the page through Mixcloud's own player

**Decision.** Rhythm Lab Radio episodes play inside the Station panel using Mixcloud's embeddable player (a small player window that Mixcloud hosts and we place in the page). This Bites episodes play in our own player.

**Why this came up.** The spec (M3) says both shows play in full in a built-in player with seek, skip 15 seconds and speed. This Bites has a public podcast feed (a list of audio files any app can read), so our own player can play it. Rhythm Lab Radio has no such feed; the only public home for the full shows is Mixcloud. If we did nothing, the Rhythm Lab cards would only be "Listen on Mixcloud" links that send people away from the campus.

**Options.**
1. Link out only. Cheapest, and it never breaks, but listeners leave the page and the spec's "plays in full" is not met.
2. Mixcloud's embedded player. Plays the full show in the page. Costs: it is Mixcloud's player, so no skip-15 or speed control from us, and we cannot pause it from outside.
3. Download the audio ourselves and host it. Gives full control, but we do not own those recordings, so this is not ours to do.

**What we chose and why.** Option 2 (Claude proposed; the reviewer asked for it where the spec requires in-page playback). It is the closest honest match to "plays in full" that does not copy anyone's audio. To keep "only one thing plays at a time" (M6), the player registers with the same hand-off the Spotify and lecture players use: starting anything else removes it, and while it is open the This Bites mini-player stays paused. A close button puts it away.

**What we gave up.** Seek bar, skip 15 seconds and speed are Mixcloud's, not ours, for Rhythm Lab only. We cannot pause the player from our own controls. It depends on Mixcloud's embed address format staying the same, and that address has not been opened in a real browser yet.

**How we'll know if this was right.** Press play on a Rhythm Lab card in the deployed preview: the show should play, and starting a lecture or a song preview should remove it and leave the episode player paused until it is released.

**What actually happened.**

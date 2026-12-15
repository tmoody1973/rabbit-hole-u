import { EmbedPlayer } from "./EmbedPlayer";

/** A saved Spotify episode (M4). What a signed-out visitor hears is checked at the deploy preview (docs/test-results.md). */
export function SpotifyEmbed({ id, title }: { id: string; title: string }) {
  return (
    <EmbedPlayer
      src={`https://open.spotify.com/embed/episode/${id}`}
      title={`Spotify player: ${title}`}
      openLabel={`Play ${title} on Spotify`}
      buttonText="▶ Play on Spotify"
      height={152}
    />
  );
}

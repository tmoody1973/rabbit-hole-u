export type BuildingId =
  | "workshop" | "library" | "lecture_hall" | "trophy_case" | "station" | "registrar" | "bookstore";

export type Source =
  | "github_repo" | "github_star" | "youtube" | "devpost" | "audible"
  | "spotify_episode" | "spotify_track" | "own_podcast" | "apple_purchase" | "rhythm_lab"
  | "mixcloud_episode" | "spotify_artist";

export interface Item {
  id: string;
  campusId: string;
  source: Source;
  building: BuildingId;
  title: string;
  summary: string | null;
  url: string;
  happenedAt: string;
  meta: Record<string, unknown>;
}

export interface Receipt {
  via: "Netlify AI Gateway";
  provider: "anthropic" | "openai" | "gemini" | "openrouter";
  model: string;
  tokensIn: number;
  tokensOut: number;
  ms: number;
  costUsd: number;
  purpose: string;
  checkedBy?: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  blurb: string | null;
  itemIds: string[];
  credits: number;
}

export interface CrateTrack {
  itemId: string;
  artist: string;
  title: string;
  firstAired: string;
  newIn2026: boolean;
  previewUrl: string | null;
  artworkUrl: string | null;
  appleUrl: string | null;
  url: string;
}

export interface CommitteeSeat {
  seat: string;
  provider: string;
  model: string;
  report: string;
  vote: string;
  /** The gateway call that wrote this seat's report; omitted when the seat has none. */
  receipt?: { provider: string; model: string; tokensIn: number; tokensOut: number; costUsd: number };
}

/** Rhythm Lab 2026 Wrapped, computed in SQL over airplays and rhythm_lab items. */
export interface Wrapped {
  shows: number;
  plays: number;
  tracks: number;
  artistBillings: number;
  firstDate: string | null;
  lastDate: string | null;
  newToShow: number;
  returning: number;
  /** New-to-the-show tracks whose first airplay was on a regular (non-special) show. */
  newRegular: number;
  topArtists: { artist: string; plays: number; shows: number }[];
  debutCount: number;
  debuts: { artist: string; plays: number }[];
  releases: { artist: string; release: string; releaseDate: string; releaseType: string | null; tracks: number }[];
  releaseCount: number;
  releaseTracks: number;
  labels: { label: string; tracks: number; artists: string[] }[];
  /** Jan..Dec, tracks new to the show on regular shows, by month of first airplay. */
  newByMonth: number[];
  specials: { showId: string; date: string; title: string; theme: string | null; tracks: number; artists: number; artistNames: string[] }[];
}

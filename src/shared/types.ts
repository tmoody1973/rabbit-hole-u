export type BuildingId =
  | "workshop" | "library" | "lecture_hall" | "trophy_case" | "station" | "registrar" | "bookstore";

export type Source =
  | "github_repo" | "github_star" | "youtube" | "devpost" | "audible"
  | "spotify_episode" | "spotify_track" | "own_podcast" | "apple_purchase" | "rhythm_lab";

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

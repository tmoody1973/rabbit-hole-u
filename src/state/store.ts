import { useSyncExternalStore } from "react";
import type { BuildingId } from "../shared/types";
import { safeStorage } from "../shared/safeStorage";
import type { AskResponse } from "../shared/api";

export type MerchId = "crewneck" | "hoodie" | "tee" | "cap" | "tote" | "mug" | "sticker";
export type Outfit = MerchId | null;
export type Lens =
  | { kind: "off" }
  | { kind: "course"; courseId: string }
  | { kind: "time"; month: number };
export type ViewMode = "orbit" | "walk" | "first";

export interface AppState {
  selected: BuildingId | null;
  /** Building under the pointer or keyboard focus; drives the hover card (U3). */
  hovered: BuildingId | null;
  /** Building whose keyboard button has focus; draws an on-canvas ring (WCAG 2.4.7). */
  focused: BuildingId | null;
  visited: BuildingId[];
  lens: Lens;
  trail: string | null;
  /** U5: Tabs is walking the trail, and the number of the stop it is at (its panel row highlights); null between stops. */
  trailWalking: boolean;
  trailStop: number | null;
  view: ViewMode;
  towerUntil: number;
  /** A voice session is live (S3): the tower beacon stays lit for as long as it is. */
  onAir: boolean;
  /** The page the voice agent last pulled up; shown by the ON AIR card until dismissed. */
  page: AskResponse | null;
  /** The campus on screen; the voice agent asks about it. "owner" until visitor campuses are wired in. */
  campusId: string;
  outfit: Outfit;
  tourStep: number;
  /** The 90 second guided tour is running (C4). */
  touring: boolean;
  /** Camera request; `nonce` makes repeat flights to the same building distinct. */
  flight: { building: BuildingId; nonce: number } | null;
  toast: string | null;
}

const K = { visited: "rhu.visited", outfit: "rhu.outfit", tour: "rhu.tour" } as const;

const initial = (): AppState => ({
  selected: null,
  hovered: null,
  focused: null,
  visited: safeStorage.getJson<BuildingId[]>(K.visited, []),
  lens: { kind: "off" },
  trail: null,
  trailWalking: false,
  trailStop: null,
  view: "orbit",
  towerUntil: 0,
  onAir: false,
  page: null,
  campusId: "owner",
  outfit: safeStorage.getJson<Outfit>(K.outfit, null),
  tourStep: safeStorage.getJson<number>(K.tour, 0),
  touring: false,
  flight: null,
  toast: null,
});

let state: AppState = initial();
const listeners = new Set<() => void>();

const set = (patch: Partial<AppState>): void => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const getState = (): AppState => state;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/** Opening a building counts as visiting it (U2, U4). */
export const select = (b: BuildingId | null) => {
  if (b) markVisited(b);
  set({ selected: b });
};
export const setHovered = (hovered: BuildingId | null) => {
  if (state.hovered !== hovered) set({ hovered });
};
export const setFocused = (focused: BuildingId | null) => {
  if (state.focused !== focused) set({ focused });
};
export const markVisited = (b: BuildingId) => {
  if (state.visited.includes(b)) return;
  const visited = [...state.visited, b];
  safeStorage.setJson(K.visited, visited);
  set({ visited });
};
export const setLens = (lens: Lens) => set({ lens });
export const setTrail = (trail: string | null) => set({ trail, trailWalking: false, trailStop: null });
export const setTrailWalking = (trailWalking: boolean) => set({ trailWalking, ...(trailWalking ? {} : { trailStop: null }) });
export const setTrailStop = (trailStop: number | null) => set({ trailStop });
export const setView = (view: ViewMode) => set({ view });
export const lightTower = (ms: number) => set({ towerUntil: Date.now() + ms });
export const setOnAir = (onAir: boolean) => {
  if (state.onAir !== onAir) set({ onAir });
};
export const setCampusId = (campusId: string) => set({ campusId });
export const showPage = (page: AskResponse) => set({ page });
export const clearPage = () => set({ page: null });
export const setOutfit = (outfit: Outfit) => {
  safeStorage.setJson(K.outfit, outfit);
  set({ outfit });
};
export const setTourStep = (tourStep: number) => {
  safeStorage.setJson(K.tour, tourStep);
  set({ tourStep });
};
export const setTouring = (touring: boolean) => set({ touring });
export const flyTo = (building: BuildingId) =>
  set({ flight: { building, nonce: (state.flight?.nonce ?? 0) + 1 } });
export const showToast = (toast: string) => set({ toast });
export const clearToast = () => set({ toast: null });

/** Tests only: rebuild state from storage. */
export const resetStore = () => set(initial());

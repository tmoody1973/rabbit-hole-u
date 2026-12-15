import { useSyncExternalStore } from "react";
import type { BuildingId } from "../shared/types";
import { safeStorage } from "../shared/safeStorage";

export type MerchId = "crewneck" | "hoodie" | "tee" | "cap" | "tote" | "mug" | "sticker" | "beanie";
export type Outfit = MerchId | null;
/** The four sweater colours Tabs can wear (K3). */
export type SweaterColor = "teal" | "brick" | "cream" | "ink";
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
  view: ViewMode;
  towerUntil: number;
  outfit: Outfit;
  /** Colour of the worn sweater; only read when `outfit` is a crewneck, hoodie or tee. */
  outfitColor: SweaterColor;
  tourStep: number;
  /** Whose year is on screen: the owner's, or a visitor's (id from /api/enroll, name is their GitHub username). */
  campus: { id: string; name: string | null };
  /** Camera request; `nonce` makes repeat flights to the same building distinct. */
  flight: { building: BuildingId; nonce: number } | null;
  toast: string | null;
}

export const OWNER = "owner";
const K = { visited: "rhu.visited", outfit: "rhu.outfit", outfitColor: "rhu.outfitColor", tour: "rhu.tour" } as const;

const initial = (): AppState => ({
  selected: null,
  hovered: null,
  focused: null,
  visited: safeStorage.getJson<BuildingId[]>(K.visited, []),
  lens: { kind: "off" },
  trail: null,
  view: "orbit",
  towerUntil: 0,
  outfit: safeStorage.getJson<Outfit>(K.outfit, null),
  outfitColor: safeStorage.getJson<SweaterColor>(K.outfitColor, "teal"),
  tourStep: safeStorage.getJson<number>(K.tour, 0),
  campus: { id: OWNER, name: null },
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

export const select = (b: BuildingId | null) => set({ selected: b });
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
export const setTrail = (trail: string | null) => set({ trail });
export const setView = (view: ViewMode) => set({ view });
export const lightTower = (ms: number) => set({ towerUntil: Date.now() + ms });
export const setOutfit = (outfit: Outfit) => {
  safeStorage.setJson(K.outfit, outfit);
  set({ outfit });
};
export const setOutfitColor = (outfitColor: SweaterColor) => {
  safeStorage.setJson(K.outfitColor, outfitColor);
  set({ outfitColor });
};
/** Back to bare Tabs in the default teal sweater. */
export const resetOutfit = () => {
  setOutfitColor("teal");
  setOutfit(null);
};
export const setTourStep = (tourStep: number) => {
  safeStorage.setJson(K.tour, tourStep);
  set({ tourStep });
};
/**
 * Switch to a visitor's campus (or back, via backToOwner). Not persisted: visitor campuses expire after seven days.
 * Whatever was open belongs to the old campus, so it closes.
 */
export const setCampus = (id: string, name: string | null) =>
  set({ campus: { id, name }, selected: null, hovered: null, focused: null, lens: { kind: "off" }, trail: null });
export const backToOwner = () => setCampus(OWNER, null);
/** True on a visitor's campus. The Station panel reads this to mark Studio B, the stacks and the record wall "off the air". */
export const isVisitorCampus = (s: AppState): boolean => s.campus.id !== OWNER;
export const useIsVisitorCampus = (): boolean => useApp(isVisitorCampus);
export const flyTo = (building: BuildingId) =>
  set({ flight: { building, nonce: (state.flight?.nonce ?? 0) + 1 } });
export const showToast = (toast: string) => set({ toast });
export const clearToast = () => set({ toast: null });

/** Tests only: rebuild state from storage. */
export const resetStore = () => set(initial());

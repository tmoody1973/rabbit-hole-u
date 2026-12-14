import type { CampusPayload } from "../../src/shared/api";
import type { BuildingId, Item } from "../../src/shared/types";

type Building = CampusPayload["buildings"][BuildingId];

/** A building with `items`; counts and month buckets default from them. */
export const building = (items: Item[] = [], over: Partial<Building> = {}): Building => ({
  count: items.length, latest: null, items, firstMonth: null, byMonth: new Array(12).fill(0), ...over,
});

const IDS: BuildingId[] = ["workshop", "library", "lecture_hall", "station", "trophy_case", "registrar", "bookstore"];

const WRAPPED: CampusPayload["wrapped"] = {
  shows: 0, plays: 0, tracks: 0, artistBillings: 0, firstDate: null, lastDate: null, newToShow: 0, returning: 0, newRegular: 0,
  topArtists: [], debutCount: 0, debuts: [], releases: [], releaseCount: 0, releaseTracks: 0, labels: [], newByMonth: new Array(12).fill(0), specials: [],
};

export type CampusInit = Omit<Partial<CampusPayload>, "buildings"> & { buildings?: Partial<Record<BuildingId, Building>> };

/**
 * A complete, type-checked CampusPayload for UI tests. Anything not given is empty, so a change to the real payload
 * shape fails the type checker here instead of slipping through an `as unknown as` cast.
 */
export function makeCampus({ buildings = {}, ...over }: CampusInit = {}): CampusPayload {
  return {
    buildings: Object.fromEntries(IDS.map((id) => [id, buildings[id] ?? building()])) as Record<BuildingId, Building>,
    courses: [],
    coursesByBuilding: {},
    trails: {},
    paLines: [],
    wrapped: WRAPPED,
    crate: [],
    pairs: [],
    countdown: [],
    colophon: { costUsd: 0, providers: 0, calls: 0 },
    migrations: { count: 0, list: [] },
    committee: [],
    degree: null,
    requests: { top: [], last5: [] },
    status: "ready",
    placements: { winner: 0, finalist: 0, honorable: 0 },
    ...over,
  };
}

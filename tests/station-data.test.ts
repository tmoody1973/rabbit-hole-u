import { describe, expect, it } from "vitest";
import type { Item } from "../src/shared/types";
import { SCOPES, groupByShow, showDate, spotifyEpisodeId } from "../src/station/stationData";

const it_ = (id: string, show?: string): Item => ({ id, campusId: "owner", source: "spotify_episode" as Item["source"], building: "station", title: id, summary: null, url: "https://x", happenedAt: "2026-01-01T00:00:00Z", meta: show ? { show } : {} });

describe("stationData", () => {
  it("showDate turns an RLR id into a date and rejects anything else", () => {
    expect(showDate("RLR-20261002")).toBe("2026-10-02");
    expect(showDate("RLR-2026100")).toBeNull();
    expect(showDate(undefined)).toBeNull();
    expect(showDate("xRLR-20261002")).toBeNull();
  });
  it("spotifyEpisodeId needs a bare alphanumeric id of 10 to 32 characters", () => {
    expect(spotifyEpisodeId({ id: "spotify_episode:0TV6AI6qKollaFOZIpjE9P" })).toBe("0TV6AI6qKollaFOZIpjE9P");
    expect(spotifyEpisodeId({ id: "spotify_episode:short" })).toBeNull();
    expect(spotifyEpisodeId({ id: "spotify_episode:a/../b?x=1aaaaaa" })).toBeNull();
    expect(spotifyEpisodeId({ id: "nocolon" })).toBeNull();
  });
  it("groupByShow orders by most saved then name, with 'Other shows' for a missing show", () => {
    const g = groupByShow([it_("a1", "Zed"), it_("a2", "Alpha"), it_("a3", "Alpha"), it_("a4"), it_("a5", "Beta")]);
    expect(g.map((x) => [x.show, x.items.length])).toEqual([["Alpha", 2], ["Beta", 1], ["Other shows", 1], ["Zed", 1]]);
  });
  it("scopes start with Everything (no scope)", () => {
    expect(SCOPES[0]).toEqual({ value: "", label: "Everything" });
  });
});

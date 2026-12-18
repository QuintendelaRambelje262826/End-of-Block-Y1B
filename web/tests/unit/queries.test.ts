import { describe, expect, it } from "vitest";
import { dataset } from "@/lib/data";
import { getMatch, getTeam, isMatchStatus, listMatches, listTeams } from "@/lib/queries";

describe("listTeams", () => {
  it("puts the highest rating first", () => {
    const teams = listTeams(dataset);
    expect(teams).toHaveLength(12);
    expect(teams[0].code).toBe("BRL");
    const ratings = teams.map((t) => t.stats!.rating);
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
  });
});

describe("getTeam", () => {
  it("gives the roster, the average rank and recent matches, newest first", () => {
    const team = getTeam(dataset, "velvet-syndicate")!;
    expect(team.roster).toHaveLength(6);
    expect(team.averageRank).toEqual({ tier: 8, subrank: 6 });
    // Its last ten finished matches: one per Shift, from #66 back to #57.
    expect(team.recentMatches.map((m) => m.shift)).toEqual(Array.from({ length: 10 }, (_, i) => `Shift #${66 - i}`));
    expect(team.recentMatches.every((m) => m.score && Math.max(...m.score) === 2)).toBe(true);
    expect("maps" in team.recentMatches[0]).toBe(false);
  });
  it("is undefined for an unknown team", () => {
    expect(getTeam(dataset, "nobody")).toBeUndefined();
  });
});

describe("listMatches", () => {
  it("filters by status", () => {
    expect(listMatches(dataset, "upcoming").map((m) => m.id)).toEqual(["sample-shift-67-semifinal"]);
    const finished = listMatches(dataset, "finished");
    expect(finished).toHaveLength(dataset.matches.length - 1);
    expect(finished[0].shift).toBe("Shift #66");
    expect(listMatches(dataset)[0].id).toBe("sample-shift-67-semifinal");
  });
  it("only knows two statuses", () => {
    expect(isMatchStatus("upcoming")).toBe(true);
    expect(isMatchStatus("live")).toBe(false);
    expect(isMatchStatus(null)).toBe(false);
  });
});

describe("getMatch", () => {
  it("includes the drafts and the head to head", () => {
    const detail = getMatch(dataset, "sample-shift-67-semifinal")!;
    expect(detail.match.maps[0].steps).toHaveLength(18);
    expect(detail.headToHead.matches).toEqual([3, 1]);
  });
  it("only counts meetings before the match, never the match itself", () => {
    expect(getMatch(dataset, "sample-shift-48")!.headToHead).toEqual({ matches: [0, 0], maps: [0, 0], meetings: [] });
    // Before Shift #63: Brass Lanterns won #48 and #59, Velvet Syndicate won #54.
    const h = getMatch(dataset, "sample-shift-63")!.headToHead;
    expect(h.matches).toEqual([2, 1]);
    expect(h.meetings.map((m) => m.shift)).toEqual(["Shift #59", "Shift #54", "Shift #48"]);
  });
  it("is undefined for an unknown match", () => {
    expect(getMatch(dataset, "nope")).toBeUndefined();
  });
});

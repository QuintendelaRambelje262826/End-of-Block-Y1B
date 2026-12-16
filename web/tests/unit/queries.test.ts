import { describe, expect, it } from "vitest";
import { dataset } from "@/lib/data";
import { getMatch, getTeam, isMatchStatus, listMatches, listTeams } from "@/lib/queries";

describe("listTeams", () => {
  it("puts the highest rating first", () => {
    expect(listTeams(dataset).map((t) => t.code)).toEqual(["BRL", "VLV"]);
    expect(listTeams(dataset)[0].stats?.rating).toBe(1612);
  });
});

describe("getTeam", () => {
  it("gives the roster, the average rank and recent matches, newest first", () => {
    const team = getTeam(dataset, "velvet-syndicate")!;
    expect(team.roster).toHaveLength(6);
    expect(team.averageRank).toEqual({ tier: 8, subrank: 6 });
    expect(team.recentMatches.map((m) => m.shift)).toEqual(["Shift #63", "Shift #59", "Shift #54", "Shift #48"]);
    expect("maps" in team.recentMatches[0]).toBe(false);
  });
  it("is undefined for an unknown team", () => {
    expect(getTeam(dataset, "nobody")).toBeUndefined();
  });
});

describe("listMatches", () => {
  it("filters by status", () => {
    expect(listMatches(dataset, "upcoming").map((m) => m.id)).toEqual(["sample-shift-67-semifinal"]);
    expect(listMatches(dataset, "finished")).toHaveLength(4);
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
  it("is undefined for an unknown match", () => {
    expect(getMatch(dataset, "nope")).toBeUndefined();
  });
});

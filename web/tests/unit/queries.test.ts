import { describe, expect, it } from "vitest";
import { dataset, modelExport } from "@/lib/data";
import { ExportSchema, buildDataset } from "@/lib/importer";
import { bestPair, divisionTables, getMatch, getTeam, hasMaps, isMatchStatus, listMatches, listTeams, nextMatchOf, resultsByShift, teamResults, testSetChance, withHeroes } from "@/lib/queries";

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

describe("divisionTables", () => {
  // The sample with one more team, which has not played.
  const newcomers = { id: "newcomers", name: "Newcomers", code: "NEW", division: "EU" };
  const data = buildDataset(ExportSchema.parse({ ...dataset, teams: [...dataset.teams, newcomers] }), { generatedAt: dataset.generatedAt });
  const [eu, na] = divisionTables(data);

  it("ranks teams within their division, equal ratings sharing a rank", () => {
    expect([eu.division, na.division]).toEqual(["EU", "NA"]);
    expect(eu.teams.map((t) => `${t.stats.ratingRank} ${t.code}`).slice(0, 4)).toEqual(["1 BRL", "2 MDF", "2 VLV", "4 CPM"]);
    expect(na.teams[0].stats.ratingRank).toBe(1);
  });
  it("keeps a team without a decided map apart, without a rank on the page", () => {
    expect(eu.teams).toHaveLength(8);
    expect(eu.inactive.map((t) => t.code)).toEqual(["NEW"]);
    expect(listTeams(data).at(-1)?.code).toBe("NEW");
    expect(hasMaps(data.teamStats.newcomers)).toBe(false);
  });
});

describe("bestPair", () => {
  it("takes the best team and the next one of the same division", () => {
    expect(bestPair(dataset)).toEqual(["brass-lanterns", "midnight-ferry"]);
    // Also when the second best team of all plays in another division.
    const data = structuredClone(dataset);
    const [topOfNa] = divisionTables(data).find((d) => d.division === "NA")!.teams;
    data.teamStats[topOfNa.id].rating = data.teamStats["midnight-ferry"].rating + 1;
    expect(listTeams(data)[1].id).toBe(topOfNa.id);
    expect(bestPair(data)).toEqual(["brass-lanterns", "midnight-ferry"]);
  });
});

describe("the season", () => {
  const since = "2026-10-01T00:00:00.000Z";
  const data = buildDataset(ExportSchema.parse(dataset), { generatedAt: dataset.generatedAt, since });

  it("splits a team's results at the same date as its stats", () => {
    const all = teamResults(dataset, "brass-lanterns");
    expect(all.season).toHaveLength(19);
    expect(all.earlier).toEqual([]);
    expect(all.season[0]).toEqual({ id: "sample-shift-48", shift: "Shift #48", round: "group stage", opponentId: "velvet-syndicate", mapsFor: 2, mapsAgainst: 0 });
    // Shift #54: listed as team 1, lost 1-2.
    expect(all.season.find((r) => r.shift === "Shift #54")).toMatchObject({ mapsFor: 1, mapsAgainst: 2 });

    const { season, earlier } = teamResults(data, "brass-lanterns");
    const { won, lost } = data.teamStats["brass-lanterns"].matches;
    expect([season.length, earlier.length]).toEqual([won + lost, 19 - won - lost]);
  });
  it("groups results by Shift, newest first", () => {
    const { season, earlier } = resultsByShift(data);
    expect(season[0].shift).toBe("Shift #66");
    expect([...season, ...earlier].flatMap((s) => s.matches)).toHaveLength(114);
  });
  it("splits a Shift that was played before and after the start of the season", () => {
    const shift = resultsByShift(data).season.at(-1)!;
    const starts = shift.matches.map((m) => m.start).sort();
    const seasonStart = starts.at(-1)!;
    expect(starts[0] < seasonStart).toBe(true);
    const { season, earlier } = resultsByShift({ ...data, seasonStart });
    expect(season.at(-1)!.shift).toBe(shift.shift);
    expect(earlier[0].shift).toBe(shift.shift);
    expect(season.flatMap((s) => s.matches).every((m) => m.start >= seasonStart)).toBe(true);
    expect(earlier.flatMap((s) => s.matches).every((m) => m.start < seasonStart)).toBe(true);
  });
});

describe("nextMatchOf", () => {
  it("finds a team's open match with the map being drafted", () => {
    const next = nextMatchOf(dataset, "velvet-syndicate")!;
    expect([next.id, next.currentMap?.mapNumber, "maps" in next]).toEqual(["sample-shift-67-semifinal", 1, false]);
    expect(nextMatchOf(dataset, "coastline-radio")).toBeUndefined();
  });
});

describe("testSetChance", () => {
  const match = dataset.matches.find((m) => m.id === "sample-shift-63")!;
  const { curve } = modelExport.maps.find((e) => e.matchId === match.id && e.mapNumber === 1)!;
  it("gives the model's chance before and after the draft", () => {
    expect(testSetChance(modelExport, match, 1)).toEqual({ before: curve[0], after: curve.at(-1), covered: 18 });
  });
  it("turns the chance round when the export lists the teams the other way", () => {
    const turned = testSetChance(modelExport, { ...match, team1Id: match.team2Id, team2Id: match.team1Id }, 1)!;
    expect(turned.before).toBeCloseTo(1 - curve[0], 10);
    expect(turned.after).toBeCloseTo(1 - curve.at(-1)!, 10);
  });
  it("shows nothing for a map outside the test set", () => {
    expect(testSetChance(modelExport, { ...match, id: "sample-shift-48" }, 1)).toBeUndefined();
    const learned = { ...modelExport, maps: modelExport.maps.map((m) => ({ ...m, inTestSet: false })) };
    expect(testSetChance(learned, match, 1)).toBeUndefined();
  });
});

describe("withHeroes", () => {
  it("leaves out heroes that the hero list doesn't have", () => {
    const haze = { id: 13, name: "Haze", role: "assassin" as const, icon: "", card: "" };
    expect(withHeroes([{ heroId: 99, maps: 4 }, { heroId: 13, maps: 2 }], new Map([[13, haze]]))).toEqual([{ heroId: 13, maps: 2, hero: haze }]);
  });
});

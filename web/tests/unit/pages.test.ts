import { describe, expect, it } from "vitest";
import { dataset, modelExport } from "@/lib/data";
import { lookupExport } from "@/lib/fallback";
import { ordinal, plural } from "@/lib/format";
import { seriesChanceOf } from "@/lib/prediction";
import { percentPair } from "@/lib/probability";
import { divisionTables, nextMatchOf, teamSeason, testSetChance } from "@/lib/queries";

describe("divisionTables", () => {
  it("ranks teams within their own division", () => {
    const tables = divisionTables(dataset);
    expect(tables.map((t) => [t.division, t.teams.length])).toEqual([
      ["EU", 8],
      ["NA", 4],
    ]);
    for (const table of tables) {
      expect(table.teams.map((t) => t.divisionRank)).toEqual(table.teams.map((_, i) => i + 1));
      expect(table.teams.every((t) => t.division === table.division)).toBe(true);
    }
  });
});

describe("teamSeason", () => {
  it("lists a team's finished matches oldest first, seen from that team", () => {
    const season = teamSeason(dataset, "brass-lanterns");
    expect(season).toHaveLength(19);
    expect(season[0]).toMatchObject({ shift: "Shift #48", opponentId: "velvet-syndicate", won: true, mapsFor: 2, mapsAgainst: 0 });
    // Shift #54: listed as team 1, lost 1-2.
    expect(season.find((s) => s.shift === "Shift #54")).toMatchObject({ won: false, mapsFor: 1, mapsAgainst: 2 });
    expect(season.filter((s) => s.won)).toHaveLength(dataset.teamStats["brass-lanterns"].matches.won);
  });
});

describe("nextMatchOf", () => {
  it("finds a team's open match with the map being drafted", () => {
    const next = nextMatchOf(dataset, "velvet-syndicate")!;
    expect(next.id).toBe("sample-shift-67-semifinal");
    expect(next.currentMap?.mapNumber).toBe(1);
    expect("maps" in next).toBe(false);
    expect(nextMatchOf(dataset, "coastline-radio")).toBeUndefined();
  });
});

describe("testSetChance", () => {
  const m63 = dataset.matches.find((m) => m.id === "sample-shift-63")!;
  it("gives the model's chance before and after the draft for a test-set map", () => {
    const entry = modelExport.maps.find((e) => e.matchId === m63.id && e.mapNumber === 1)!;
    expect(testSetChance(modelExport, m63, 1)).toEqual({ before: entry.curve[0], after: entry.curve[entry.curve.length - 1] });
  });
  it("turns the chance round when the export lists the teams the other way", () => {
    const chance = testSetChance(modelExport, m63, 1)!;
    const turned = testSetChance(modelExport, { ...m63, team1Id: m63.team2Id, team2Id: m63.team1Id }, 1)!;
    expect(turned.before).toBeCloseTo(1 - chance.before, 10);
    expect(turned.after).toBeCloseTo(1 - chance.after, 10);
  });
  it("shows nothing for a map outside the test set", () => {
    expect(testSetChance(modelExport, dataset.matches.find((m) => m.id === "sample-shift-48")!, 1)).toBeUndefined();
    expect(testSetChance(modelExport, dataset.matches.find((m) => m.id === "sample-shift-67-semifinal")!, 1)).toBeUndefined();
  });
});

describe("what-ifs from the export", () => {
  it("never answer a what-if with a finished test-set map, but do answer for that match", () => {
    const entry = modelExport.maps.find((e) => e.inTestSet && e.team1Id !== "brass-lanterns" && e.team2Id !== "brass-lanterns")!;
    const req = { team1Id: entry.team1Id, team2Id: entry.team2Id, bestOf: 3 as const, mapNumber: entry.mapNumber, draft: { format: "3-ban" as const, steps: [] } };
    expect(lookupExport(modelExport, req)).toEqual({ miss: "no_pair" });
    const forMatch = lookupExport(modelExport, { ...req, matchId: entry.matchId });
    expect("prediction" in forMatch && forMatch.prediction.pTeam1Map).toBe(entry.curve[0]);
  });
});

describe("seriesChanceOf", () => {
  it("gives the design's 64% for the semifinal after 12 steps", () => {
    const p = seriesChanceOf({ pTeam1Map: 0.611, beforeDraft: { pTeam1Map: 0.581 } }, 3, [0, 0]);
    expect(p).toBeCloseTo(0.635, 3);
    expect(percentPair(p)).toEqual([64, 36]);
  });
});

describe("ordinal and plural", () => {
  it("write ranks and counts", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 112].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "112th"]);
    expect(plural(1, "map")).toBe("1 map");
    expect(plural(48, "map")).toBe("48 maps");
    expect(plural(2, "match", "matches")).toBe("2 matches");
  });
});

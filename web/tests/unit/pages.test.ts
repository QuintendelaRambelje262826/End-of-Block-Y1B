import { describe, expect, it } from "vitest";
import { dataset, modelExport } from "@/lib/data";
import { lookupExport } from "@/lib/fallback";
import { noHeroesText, ordinal, plural, ratePercent } from "@/lib/format";
import { ModelExportSchema } from "@/lib/schemas";
import { mapVerdict, seriesChanceOf } from "@/lib/prediction";
import { percentPair } from "@/lib/probability";
import { compareHeroRows, type SortKey } from "@/components/HeroTable";
import { ExportSchema, buildDataset } from "@/lib/importer";
import { divisionTables, hasMaps, listTeams, nextMatchOf, teamSeason, testSetChance } from "@/lib/queries";
import { resolveOpenMatch } from "@/lib/teams";

describe("divisionTables", () => {
  it("ranks teams within their own division", () => {
    const tables = divisionTables(dataset);
    expect(tables.map((t) => [t.division, t.teams.length])).toEqual([
      ["EU", 8],
      ["NA", 4],
    ]);
    for (const table of tables) {
      // Equal ratings share a rank, and the next rank skips: 1, 2, 2, 4.
      const ratings = table.teams.map((t) => t.stats!.rating);
      expect(table.teams.map((t) => t.divisionRank)).toEqual(ratings.map((r) => ratings.indexOf(r) + 1));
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
    expect(testSetChance(modelExport, m63, 1)).toEqual({ before: entry.curve[0], after: entry.curve[entry.curve.length - 1], covered: 18 });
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
  const open = new Set(["sample-shift-67-semifinal"]);
  const entry = modelExport.maps.find((e) => e.inTestSet && e.team1Id !== "brass-lanterns" && e.team2Id !== "brass-lanterns")!;
  const req = { team1Id: entry.team1Id, team2Id: entry.team2Id, bestOf: 3 as const, mapNumber: entry.mapNumber, draft: { format: "3-ban" as const, steps: [] } };
  it("never take a chance from a finished match, but do answer for that match by its id", () => {
    expect(lookupExport(modelExport, req, open)).toEqual({ miss: "no_pair" });
    const forMatch = lookupExport(modelExport, { ...req, matchId: entry.matchId }, open);
    expect("prediction" in forMatch && forMatch.prediction.pTeam1Map).toBe(entry.curve[0]);
  });
  it("ignore a finished map without the test-set flag too: it may be one the model learned from", () => {
    const trained = { ...entry, inTestSet: undefined };
    const exp = { ...modelExport, maps: [trained] };
    expect(lookupExport(exp, req, open)).toEqual({ miss: "no_pair" });
  });
  it("answer a what-if between the teams of an open match", () => {
    const semi = { ...req, team1Id: "brass-lanterns", team2Id: "velvet-syndicate", mapNumber: 1 };
    const result = lookupExport(modelExport, semi, open);
    expect("prediction" in result && result.prediction.pTeam1Map).toBe(0.581);
    expect(lookupExport(modelExport, semi)).toEqual({ miss: "no_pair" });
  });
});

describe("resolveOpenMatch", () => {
  const semi = { id: "semi", start: "2026-12-18T20:00:00.000Z", bestOf: 3 as const, score: [0, 0] as [number, number], team1Id: "a", team2Id: "b" };
  const final = { ...semi, id: "final", start: "2026-12-25T20:00:00.000Z", bestOf: 5 as const };
  const matches = [semi, final];
  it("keeps the page's own match while the pair is its two teams", () => {
    expect(resolveOpenMatch(matches, { a: "a", b: "b" }, "final")).toEqual({ match: final, flipped: false });
  });
  it("falls back to the earliest open match otherwise", () => {
    expect(resolveOpenMatch(matches, { a: "a", b: "b" }, undefined)?.match.id).toBe("semi");
    expect(resolveOpenMatch(matches, { a: "b", b: "a" }, "final")).toEqual({ match: semi, flipped: true });
    expect(resolveOpenMatch([{ ...final, score: [3, 1] as [number, number] }, semi], { a: "a", b: "b" }, "final")?.match.id).toBe("semi");
  });
});

describe("ranks and teams without maps", () => {
  const extra = { id: "newcomers", name: "Newcomers", code: "NEW", division: "EU" as const };
  const data = buildDataset(
    ExportSchema.parse({ teams: [...dataset.teams, extra], players: dataset.players, matches: dataset.matches }),
    { generatedAt: "2026-12-18T12:00:00Z" },
  );
  it("ranks within the division, equal ratings sharing a rank", () => {
    const eu = divisionTables(data).find((t) => t.division === "EU")!;
    expect(eu.teams.slice(0, 4).map((t) => [t.code, t.divisionRank])).toEqual([
      ["BRL", 1],
      ["MDF", 2],
      ["VLV", 2],
      ["CPM", 4],
    ]);
    expect(divisionTables(data).find((t) => t.division === "NA")!.teams[0].divisionRank).toBe(1);
  });
  it("puts a team without a decided map last, without a rank", () => {
    const eu = divisionTables(data).find((t) => t.division === "EU")!;
    expect(eu.ranked).toBe(8);
    expect(eu.teams.at(-1)).toMatchObject({ code: "NEW", divisionRank: null });
    expect(listTeams(data).at(-1)?.code).toBe("NEW");
    expect(hasMaps(data.teamStats.newcomers)).toBe(false);
    expect(data.teamStats.newcomers.ratingRank).toBe(9);
  });
});

describe("the season start", () => {
  it("is kept in the dataset, and the season line starts there like the stats", () => {
    const data = buildDataset(ExportSchema.parse({ teams: dataset.teams, players: dataset.players, matches: dataset.matches }), {
      generatedAt: "2026-12-18T12:00:00Z",
      since: "2026-10-01T00:00:00.000Z",
    });
    expect(data.seasonStart).toBe("2026-10-01T00:00:00.000Z");
    const season = teamSeason(data, "brass-lanterns");
    expect(season.every((s) => s.start >= "2026-10-01")).toBe(true);
    expect(season.filter((s) => s.won)).toHaveLength(data.teamStats["brass-lanterns"].matches.won);
    expect(season).toHaveLength(data.teamStats["brass-lanterns"].matches.won + data.teamStats["brass-lanterns"].matches.lost);
  });
});

describe("hero table sorting", () => {
  const hero = (id: number, name: string) => ({ id, name, role: "mystic" as const, icon: "", card: "" });
  const rows = [
    { hero: hero(1, "Alpha"), picks: 3, won: 3, bans: 0, ranked: null },
    { hero: hero(2, "Bravo"), picks: 5, won: 1, bans: 2, ranked: { wins: 40, matches: 100 } },
    { hero: hero(3, "Charlie"), picks: 10, won: 6, bans: 1, ranked: { wins: 60, matches: 100 } },
    { hero: hero(4, "Delta"), picks: 0, won: 0, bans: 4, ranked: { wins: 0, matches: 0 } },
  ];
  const order = (key: SortKey, descending: boolean) => [...rows].sort((a, b) => compareHeroRows(a, b, { key, descending })).map((r) => r.hero.name);
  it("puts heroes without a rate last whichever way a rate column runs", () => {
    expect(order("winRate", true)).toEqual(["Charlie", "Bravo", "Alpha", "Delta"]);
    expect(order("winRate", false)).toEqual(["Bravo", "Charlie", "Alpha", "Delta"]);
    expect(order("ranked", false)).toEqual(["Bravo", "Charlie", "Alpha", "Delta"]);
  });
  it("sorts counts and names both ways", () => {
    expect(order("bans", true)).toEqual(["Delta", "Bravo", "Charlie", "Alpha"]);
    expect(order("name", false)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });
});

describe("seriesChanceOf", () => {
  it("gives the design's 64% for the semifinal after 12 steps", () => {
    const p = seriesChanceOf({ pTeam1Map: 0.611, beforeDraft: { pTeam1Map: 0.581 } }, 3, [0, 0]);
    expect(p).toBeCloseTo(0.635, 3);
    expect(percentPair(p)).toEqual([64, 36]);
  });
});

describe("mapVerdict", () => {
  const names = ["Static Orchard", "Copper Moths"] as const;
  it("calls 55% or less a coin flip, never an upset", () => {
    expect(mapVerdict({ before: 0.47, after: 0.53, covered: 18, draftSteps: 18, winner: 2, names })).toBe(
      "After the draft, the model gave Static Orchard 53%, up from 47% before the draft. That is a coin flip; Copper Moths won.",
    );
    expect(mapVerdict({ before: 0.5, after: 0.5, covered: 18, draftSteps: 18, winner: 1, names })).toBe("After the draft, the model had the map even. That is a coin flip; Static Orchard won.");
  });
  it("says whether the favourite won, and how often underdogs like this win", () => {
    expect(mapVerdict({ before: 0.72, after: 0.73, covered: 18, draftSteps: 18, winner: 1, names })).toBe(
      "After the draft, the model gave Static Orchard 73%, up from 72% before the draft. Static Orchard won, as the model expected.",
    );
    expect(mapVerdict({ before: 0.74, after: 0.75, covered: 16, draftSteps: 16, winner: 2, names })).toBe(
      "After the draft, the model gave Static Orchard 75%, up from 74% before the draft. Copper Moths won as the underdog, with 25%: the model expects that about 1 map in 4.",
    );
  });
  it("only says 'after the draft' when the chance saw the whole draft", () => {
    expect(mapVerdict({ before: 0.62, after: 0.62, covered: 0, draftSteps: 0, winner: 1, names })).toBe(
      "Before the draft, the model gave Static Orchard 62%. Static Orchard won, as the model expected.",
    );
    expect(mapVerdict({ before: 0.6, after: 0.66, covered: 12, draftSteps: 18, winner: 1, names })).toMatch(/^After 12 of 18 draft steps, the model gave Static Orchard 66%, up from 60%/);
  });
});

describe("ratePercent", () => {
  it("never shows a rate that is not zero as 0%, and needs 5 maps", () => {
    expect(ratePercent(1, 223)).toBe("<1%");
    expect(ratePercent(0, 223)).toBe("0%");
    expect(ratePercent(103, 223)).toBe("46%");
    expect(ratePercent(3, 4)).toBeNull();
    expect(ratePercent(222, 223)).toBe(">99%");
    expect(ratePercent(223, 223)).toBe("100%");
  });
});

describe("noHeroesText", () => {
  it("names the chosen role, so it never blames the search for the filter", () => {
    expect(noHeroesText("haze", "healer")).toBe('No healers match "haze".');
    expect(noHeroesText("zzz", "all")).toBe('No heroes match "zzz".');
    expect(noHeroesText("", "marksman")).toBe("No marksmen in the hero list.");
  });
});

describe("the model export", () => {
  it("refuses two entries for the same map of a match", () => {
    const twice = { ...modelExport, maps: [modelExport.maps[0], modelExport.maps[0]] };
    expect(ModelExportSchema.safeParse(twice).success).toBe(false);
    expect(ModelExportSchema.safeParse(modelExport).success).toBe(true);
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

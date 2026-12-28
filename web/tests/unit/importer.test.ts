import { describe, expect, it } from "vitest";
import sampleDataset from "@/data/sample/dlns.json";
import { ExportSchema, accountId, buildDataset, parseRanks } from "@/lib/importer";
import { DatasetSchema } from "@/lib/schemas";

const exportData = ExportSchema.parse({ teams: sampleDataset.teams, players: sampleDataset.players, matches: sampleDataset.matches });

describe("accountId", () => {
  it("turns a Steam64 id into the Deadlock API's account id", () => {
    expect(accountId("76561197984628250")).toBe(24362522);
  });
  it("refuses anything that is not a player's Steam64 id", () => {
    expect(() => accountId("1234")).toThrow();
    expect(() => accountId("76561197960265728")).toThrow();
    expect(() => accountId("7656119x984628250")).toThrow();
  });
});

describe("parseRanks", () => {
  it("keeps ranked players and leaves out unranked ones and bad rows", () => {
    const ranks = parseRanks([
      { account_id: 5, badge: 94, rank: 9, subrank: 4, last_match: null },
      { account_id: 6, badge: 0, rank: 0, subrank: 0, last_match: null },
      { account_id: 7, rank: 12, subrank: 1 },
      { nonsense: true },
    ]);
    expect([...ranks.entries()]).toEqual([[5, { tier: 9, subrank: 4 }]]);
    expect(parseRanks({ error: "rate limited" }).size).toBe(0);
  });
});

describe("buildDataset", () => {
  const dataset = buildDataset(exportData, { generatedAt: "2026-12-16T12:00:00.000Z" });

  it("makes a valid dataset from the sample export", () => {
    expect(DatasetSchema.safeParse(dataset).success).toBe(true);
    expect(dataset.sample).toBe(false);
  });

  it("says how fresh the data is: the latest finished match", () => {
    expect(dataset.dataUpTo).toBe("2026-12-12T02:00:00.000Z");
  });

  it("derives the stats from the matches, the same as the stored sample", () => {
    // scripts/make-sample.ts writes the sample through buildDataset, so the stored stats must match a rebuild.
    expect(dataset.teamStats).toEqual(sampleDataset.teamStats);
    expect(dataset.heroStats).toEqual(sampleDataset.heroStats);
    expect(dataset.draftedMaps).toBe(sampleDataset.draftedMaps);
    const stats = Object.values(dataset.teamStats);
    const finished = dataset.matches.filter((m) => m.score && Math.max(...m.score) === (m.bestOf + 1) / 2);
    expect(stats.reduce((sum, s) => sum + s.matches.won, 0)).toBe(finished.length);
    expect(stats.reduce((sum, s) => sum + s.maps.won, 0)).toBe(stats.reduce((sum, s) => sum + s.maps.lost, 0));
  });

  it("adds ranks from the Deadlock API to players with a Steam64 id", () => {
    const withSteam = { ...exportData, players: [{ name: "Tester", teamId: "brass-lanterns", steamId: "76561197984628250" }] };
    const ranked = buildDataset(withSteam, { generatedAt: "2026-12-16T12:00:00.000Z", ranks: new Map([[24362522, { tier: 9, subrank: 4 }]]) });
    expect(ranked.players[0].rank).toEqual({ tier: 9, subrank: 4 });
  });

  it("refuses an export that breaks the contract", () => {
    const broken = structuredClone(exportData);
    broken.matches[0].team2Id = "nobody";
    expect(() => buildDataset(broken, { generatedAt: "2026-12-16T12:00:00.000Z" })).toThrow();
  });
});

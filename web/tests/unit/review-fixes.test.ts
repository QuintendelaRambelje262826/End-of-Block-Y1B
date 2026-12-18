import { describe, expect, it } from "vitest";
import sampleExport from "@/data/sample/model-export.json";
import { DEFAULT_ORDERS, parsePickBanOrder } from "@/lib/draft";
import { lookupExport } from "@/lib/fallback";
import { sharedSteps, tooLittleData } from "@/lib/prediction";
import { percentPair } from "@/lib/probability";
import { MatchSchema, ModelExportSchema, type PredictRequest } from "@/lib/schemas";
import { currentMapOf } from "@/lib/teams";

/** Regression tests for the findings of the 16 December code review. */

describe("percentPair is the same seen from either side", () => {
  it("mirrors exactly for every three-decimal chance", () => {
    for (let i = 0; i <= 1000; i++) {
      const [a, b] = percentPair(i / 1000);
      const [c, d] = percentPair(1 - i / 1000);
      expect([a, b]).toEqual([d, c]);
    }
  });
  it("rounds the favourite at exactly .5 the same way from both sides", () => {
    expect(percentPair(0.875)).toEqual([88, 12]);
    expect(percentPair(0.125)).toEqual([12, 88]);
  });
});

describe("the export lookup", () => {
  const recorded = ModelExportSchema.parse(sampleExport).maps[0];
  const steps = parsePickBanOrder(DEFAULT_ORDERS["3-ban"]).map((s, i) => (i < 12 ? { ...s, heroId: recorded.heroIds[i] } : s));
  const req: PredictRequest = { team1Id: "brass-lanterns", team2Id: "velvet-syndicate", bestOf: 3, mapNumber: 1, draft: { format: "3-ban", steps } };
  // An earlier meeting of the same teams on map 1, listed first, with a different draft.
  const earlier = { ...recorded, matchId: "earlier-meeting", heroIds: [99, 98, 97], curve: [0.5, 0.5, 0.5, 0.5] };
  const exp = ModelExportSchema.parse({ ...sampleExport, maps: [earlier, ...sampleExport.maps] });

  it("skips an earlier meeting with another draft instead of giving up", () => {
    const result = lookupExport(exp, req, new Set(["sample-shift-67-semifinal", "earlier-meeting"]));
    expect("prediction" in result && result.prediction.pTeam1Map).toBeCloseTo(0.611, 10);
  });
  it("uses only the requested match when the request names one", () => {
    const result = lookupExport(exp, { ...req, matchId: "earlier-meeting" });
    expect(result).toEqual({ miss: "draft_differs" });
  });
  it("tells a pair it has never seen from a draft it has not recorded", () => {
    expect(lookupExport(exp, { ...req, team2Id: "someone-else" })).toEqual({ miss: "no_pair" });
  });
});

describe("currentMapOf", () => {
  const base = { bestOf: 3 as const, score: [0, 0] as [number, number] };
  const draft = parsePickBanOrder(DEFAULT_ORDERS["2-ban"]).map((s, i) => ({ ...s, heroId: i + 1 }));

  it("is the first map without a winner", () => {
    const m = { ...base, maps: [{ mapNumber: 1, format: "2-ban" as const, steps: draft.slice(0, 16), winner: undefined }] };
    expect(currentMapOf(m)?.mapNumber).toBe(1);
  });
  it("moves to the next map between maps, with an empty draft in the same format", () => {
    const m = { ...base, score: [1, 0] as [number, number], maps: [{ mapNumber: 1, format: "2-ban" as const, steps: draft, winner: 1 as const }] };
    const current = currentMapOf(m)!;
    expect(current.mapNumber).toBe(2);
    expect(current.format).toBe("2-ban");
    expect(current.steps.every((s) => s.heroId === undefined)).toBe(true);
  });
  it("starts map 1 for a match without map data, and is undefined for a finished match", () => {
    expect(currentMapOf({ ...base, maps: [] })).toMatchObject({ mapNumber: 1, format: "3-ban" });
    expect(currentMapOf({ ...base, score: [2, 1], maps: [] })).toBeUndefined();
  });
});

describe("match validation", () => {
  const match = {
    id: "x",
    start: "2026-12-18T21:00:00+01:00",
    division: "EU",
    shift: "Shift #1",
    round: "group stage",
    bestOf: 3,
    team1Id: "a",
    team2Id: "b",
    maps: [],
  };
  it("stores the start time in UTC, so string order is time order", () => {
    expect(MatchSchema.parse(match).start).toBe("2026-12-18T20:00:00.000Z");
  });
  it("refuses a score where both teams reached the maps needed", () => {
    expect(MatchSchema.safeParse({ ...match, score: [2, 2] }).success).toBe(false);
    expect(MatchSchema.safeParse({ ...match, score: [2, 1] }).success).toBe(true);
  });
});

describe("helpers for the Predict view", () => {
  it("counts the steps two drafts share", () => {
    expect(sharedSteps([{ heroId: 1 }, { heroId: 2 }, {}], [{ heroId: 1 }, { heroId: 3 }])).toBe(1);
    expect(sharedSteps([{ heroId: 1 }, {}], [{ heroId: 1 }, {}])).toBe(1);
  });
  it("calls too little data below 3 maps for either team", () => {
    expect(tooLittleData({ dataCounts: { team1Maps: 2, team2Maps: 40, meetings: 0 } })).toBe(true);
    expect(tooLittleData({ dataCounts: { team1Maps: 3, team2Maps: 40, meetings: 0 } })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { dataset, matchesLite, modelExport } from "@/lib/data";
import { predictionFromExport } from "@/lib/fallback";
import { biggestSwing, mirrorPrediction, reasonsForLeader } from "@/lib/prediction";
import { averageRank, findOpenMatch, formLabel, headToHead, upcomingMatch } from "@/lib/teams";
import { rangesOverlap, wilson } from "@/lib/stats";
import { formatCount, formatDay, formatMatchTime, rankName } from "@/lib/format";
import { fallbackRanks } from "@/lib/deadlock-api";
import type { PredictRequest } from "@/lib/schemas";

const matches = matchesLite();
const upcoming = upcomingMatch(matches)!;

function request(stepsDone: number, flipped = false): PredictRequest {
  const steps = upcoming.currentMap!.steps.map((s, i) => {
    const base = { step: s.step, team: s.team, action: s.action };
    const withHero = i < stepsDone ? { ...base, heroId: s.heroId ?? 100 + i } : base;
    return flipped ? { ...withHero, team: (withHero.team === 1 ? 2 : 1) as 1 | 2 } : withHero;
  });
  return {
    team1Id: flipped ? upcoming.team2Id : upcoming.team1Id,
    team2Id: flipped ? upcoming.team1Id : upcoming.team2Id,
    bestOf: 3,
    mapNumber: 1,
    draft: { format: "3-ban", steps },
  };
}

describe("sample data", () => {
  it("opens on the semifinal, map 1, 12 steps done", () => {
    expect(upcoming.id).toBe("sample-shift-67-semifinal");
    expect(upcoming.currentMap?.steps.filter((s) => s.heroId !== undefined)).toHaveLength(12);
  });
  it("finds the open match in either order", () => {
    expect(findOpenMatch(matches, "velvet-syndicate", "brass-lanterns")).toEqual({ match: upcoming, flipped: true });
  });
  it("computes the head to head of the design: 3-1 in matches, 7-4 in maps", () => {
    const h = headToHead(matches, "brass-lanterns", "velvet-syndicate");
    expect(h.matches).toEqual([3, 1]);
    expect(h.maps).toEqual([7, 4]);
    expect(h.meetings.map((m) => m.shift)).toEqual(["Shift #63", "Shift #59", "Shift #54", "Shift #48"]);
  });
  it("averages ranks", () => {
    const vlv = dataset.players.filter((p) => p.teamId === "velvet-syndicate");
    expect(averageRank(vlv)).toEqual({ tier: 8, subrank: 6 });
    expect(rankName({ tier: 8, subrank: 6 }, fallbackRanks())).toBe("Oracle 6");
    expect(averageRank([])).toBeUndefined();
  });
  it("labels form for screen readers", () => {
    expect(formLabel(["W", "W", "L", "W", "W"])).toBe("Win, win, loss, win, win");
  });
});

describe("predictions from the export", () => {
  it("gives the design's numbers for the recorded state", () => {
    const p = predictionFromExport(modelExport, request(12))!;
    expect(p.pTeam1Map).toBeCloseTo(0.611, 10);
    expect(p.rangeTeam1Map).toEqual([0.54, 0.68]);
    expect(p.reasons).toEqual([
      { label: "DLNS rating gap", points: 6 },
      { label: "Draft so far", points: 3 },
      { label: "Recent form", points: 2 },
    ]);
    expect(p.draftCurve).toHaveLength(13);
    expect(p.suggestions?.find((s) => s.when === "now")?.items[0].heroId).toBe(27);
  });
  it("walks back along the curve when steps are undone", () => {
    const p = predictionFromExport(modelExport, request(6))!;
    expect(p.pTeam1Map).toBeCloseTo(0.582, 10);
    expect(p.rangeTeam1Map).toBeUndefined();
    expect(p.suggestions).toBeUndefined();
    expect(predictionFromExport(modelExport, request(0))!.reasons.map((r) => r.label)).toEqual(["DLNS rating gap", "Recent form"]);
  });
  it("has nothing for a draft that differs from the recorded one", () => {
    expect(predictionFromExport(modelExport, request(13))).toBeUndefined();
  });
  it("mirrors when the teams are given the other way round", () => {
    const p = predictionFromExport(modelExport, request(12, true))!;
    expect(p.pTeam1Map).toBeCloseTo(0.389, 10);
    expect(p.dataCounts).toEqual({ team1Maps: 44, team2Maps: 46, meetings: 4 });
    expect(p.suggestions?.find((s) => s.when === "now")?.forTeam).toBe(1);
    expect(mirrorPrediction(p).pTeam1Map).toBeCloseTo(0.611, 10);
  });
  it("finds the biggest swing of the design: step 6, -3", () => {
    const p = predictionFromExport(modelExport, request(12))!;
    expect(biggestSwing(p.draftCurve!)).toEqual({ step: 6, change: -3 });
  });
  it("shows reasons from the leader's side", () => {
    const p = predictionFromExport(modelExport, request(12))!;
    expect(reasonsForLeader(p, 2)[0]).toEqual({ label: "DLNS rating gap", points: -6 });
  });
});

describe("track record numbers", () => {
  it("gives the design's ranges: model 58 to 75%, baseline 55 to 73%", () => {
    const t = modelExport.trackRecord;
    const model = wilson(t.modelCorrect, t.testMaps).map((x) => Math.round(x * 100));
    const base = wilson(t.baselineCorrect, t.testMaps).map((x) => Math.round(x * 100));
    expect(model).toEqual([58, 75]);
    expect(base).toEqual([55, 73]);
    expect(rangesOverlap(wilson(75, 112), wilson(72, 112))).toBe(true);
  });
  it("handles an empty sample", () => {
    expect(wilson(0, 0)).toEqual([0, 1]);
  });
});

describe("formatting", () => {
  it("writes dates and times like the design", () => {
    expect(formatMatchTime("2026-12-18T20:00:00Z")).toBe("Fri 18 Dec 2026, 21:00 CET");
    expect(formatDay("2026-11-20T20:00:00Z")).toBe("20 Nov 2026");
    expect(formatCount(24889)).toBe("24,889");
  });
});

import { describe, expect, it } from "vitest";
import { matchesLite, winModel } from "@/lib/data";
import { swapSides, undoLast, type DraftStep } from "@/lib/draft";
import { biggestSwing, mapVerdict, mirrorPrediction, reasonsForLeader, seriesChanceOf, sharedSteps, tooLittleData } from "@/lib/prediction";
import { percentPair } from "@/lib/probability";
import { upcomingMatch } from "@/lib/teams";
import type { Prediction } from "@/lib/schemas";
import { predictWith } from "@/lib/win-model";

/** The sample's semifinal: Brass Lanterns against Velvet Syndicate, 12 of 18 steps drafted. */
const { team1Id, team2Id, currentMap } = upcomingMatch(matchesLite())!;
const ask = (steps: DraftStep[]) => predictWith(winModel, { team1Id, team2Id, draft: { format: "3-ban", steps } });
const now = ask(currentMap!.steps);

describe("the chance for a draft", () => {
  it("moves with every step", () => {
    expect(percentPair(now.beforeDraft.pTeam1Map)).toEqual([58, 42]);
    expect(percentPair(now.pTeam1Map)).toEqual([62, 38]);
    expect(now.draftCurve).toHaveLength(13);
    expect(ask(undoLast(currentMap!.steps)).pTeam1Map).toBe(now.draftCurve[11].pTeam1Map);
  });
  it("mirrors exactly when the teams are swapped", () => {
    const swapped = predictWith(winModel, { team1Id: team2Id, team2Id: team1Id, draft: { format: "3-ban", steps: swapSides(currentMap!.steps) } });
    // 1 - 0.4 is not exactly 0.6 for a computer, and the model lists the picks of team 1 first.
    const comparable = (p: Prediction): unknown =>
      JSON.parse(
        JSON.stringify({ ...p, suggestions: p.suggestions.toSorted((a, b) => a.forTeam - b.forTeam) }, (_key, value: unknown) =>
          typeof value === "number" ? Number(value.toFixed(8)) : value,
        ),
      );
    expect(now.suggestions).not.toEqual([]);
    expect(comparable(mirrorPrediction(swapped))).toEqual(comparable(now));
    expect(mirrorPrediction({ ...now, dataCounts: { team1Maps: 46, team2Maps: 44, meetings: 4 } }).dataCounts).toEqual({ team1Maps: 44, team2Maps: 46, meetings: 4 });
  });
  it("gives the series chance: this map with its draft, later maps without one", () => {
    const p = seriesChanceOf({ pTeam1Map: 0.611, beforeDraft: { pTeam1Map: 0.581 } }, 3, [0, 0]);
    expect(p).toBeCloseTo(0.635, 3);
  });
});

describe("reasonsForLeader", () => {
  const reasons = (before: number, after: number, leader: 1 | 2) => reasonsForLeader({ beforeDraft: { pTeam1Map: before }, pTeam1Map: after }, leader);

  it("adds up to the chances on the page, before the draft and now, from either side", () => {
    for (const [before, after] of [[now.beforeDraft.pTeam1Map, now.pTeam1Map], [0.8645, 0.8871], [0.4951, 0.3049]]) {
      for (const leader of [1, 2] as const) {
        const points = new Map(reasons(before, after, leader).map((r) => [r.label, r.points]));
        const ratings = points.get("Player ratings") ?? 0;
        expect(50 + ratings).toBe(percentPair(before)[leader - 1]);
        expect(50 + ratings + (points.get("Draft so far") ?? 0)).toBe(percentPair(after)[leader - 1]);
      }
    }
  });
  it("puts the biggest first, and leaves out what adds nothing", () => {
    expect(reasons(0.52, 0.61, 1)).toEqual([
      { label: "Draft so far", points: 9 },
      { label: "Player ratings", points: 2 },
    ]);
    expect(reasons(0.86, 0.86, 1).map((r) => r.label)).toEqual(["Player ratings"]);
    expect(reasons(0.5, 0.5, 1)).toEqual([]);
  });
});

describe("helpers of the Predict page", () => {
  it("finds the step that moved the chance most, from 2 points", () => {
    const curve = (...chances: number[]) => chances.map((pTeam1Map, step) => ({ step, pTeam1Map }));
    expect(biggestSwing(curve(0.5, 0.51, 0.55, 0.52))).toEqual({ step: 2, change: 4 });
    expect(biggestSwing(curve(0.5, 0.51))).toBeUndefined();
  });
  it("counts the steps two drafts share", () => {
    expect(sharedSteps([{ heroId: 1 }, { heroId: 2 }, {}], [{ heroId: 1 }, { heroId: 3 }])).toBe(1);
    expect(sharedSteps([{ heroId: 1 }, {}], [{ heroId: 1 }, {}])).toBe(1);
  });
  it("calls it too little data below 3 maps for either team", () => {
    expect(tooLittleData({ dataCounts: { team1Maps: 2, team2Maps: 40, meetings: 0 } })).toBe(true);
    expect(tooLittleData({ dataCounts: { team1Maps: 3, team2Maps: 40, meetings: 0 } })).toBe(false);
  });
});

describe("mapVerdict", () => {
  const said = (before: number, after: number, winner: 1 | 2, covered = 18, draftSteps = 18) =>
    mapVerdict({ before, after, covered, draftSteps, winner, names: ["Static Orchard", "Copper Moths"] });

  it("calls 55% or less a coin flip, never an upset", () => {
    expect(said(0.47, 0.53, 2)).toBe("After the draft, the model gave Static Orchard 53%, up from 47% before the draft. That is a coin flip; Copper Moths won.");
    expect(said(0.5, 0.5, 1)).toBe("After the draft, the model had the map even. That is a coin flip; Static Orchard won.");
  });
  it("says whether the favourite won, and how often underdogs like this one win", () => {
    expect(said(0.72, 0.73, 1)).toBe("After the draft, the model gave Static Orchard 73%, up from 72% before the draft. Static Orchard won, as the model expected.");
    expect(said(0.74, 0.75, 2)).toBe(
      "After the draft, the model gave Static Orchard 75%, up from 74% before the draft. Copper Moths won as the underdog, with 25%: the model expects that about 1 map in 4.",
    );
  });
  it("only says 'after the draft' when the chance has seen the whole draft", () => {
    expect(said(0.62, 0.62, 1, 0, 0)).toBe("Before the draft, the model gave Static Orchard 62%. Static Orchard won, as the model expected.");
    expect(said(0.6, 0.66, 1, 12, 18)).toMatch(/^After 12 of 18 draft steps, the model gave Static Orchard 66%, up from 60%/);
  });
});

/**
 * The team's final model, the same as service/win_model.py: the site has its own copy, so it can always answer.
 * tests/fixtures/model_contract.json (in the project folder) holds both versions to the same answers.
 *
 *   chance of team 1 = 1 / (1 + 10 ** ((points of team 2 - points of team 1) / 400))
 *   points of a team = strength of its players + points of its picked heroes
 */
import { z } from "zod";
import type { DraftStep, Side } from "./draft";
import type { Prediction, PredictRequest, Suggestion } from "./schemas";

const TeamStrengthSchema = z.object({
  /** Night Shift maps played, and matches played against each other team. */
  maps: z.number().int().min(0),
  meetings: z.record(z.string(), z.number().int().min(0)),
  strength: z.number(),
  /** The strength in reruns of the ratings with other days, for the likely range. */
  reruns: z.array(z.number()).min(1),
});
type TeamStrength = z.infer<typeof TeamStrengthSchema>;

/** service/model.json, without the parts the site has from elsewhere. */
export const WinModelSchema = z.object({
  modelVersion: z.string().min(1),
  heroPoints: z.record(z.string(), z.number()),
  teams: z.record(z.string(), TeamStrengthSchema),
});
export type WinModel = z.infer<typeof WinModelSchema>;

/** A team the model doesn't know has no maps, so the site shows "Not enough data to call" instead of this guess. */
const NEW_TEAM: TeamStrength = { maps: 0, meetings: {}, strength: 1500, reruns: [1500] };
const MAX_SUGGESTIONS = 5;

/** Halves go away from zero, so a team and its opponent always get the same number with another sign. */
const round = (value: number, digits: number) => (Math.sign(value) * Math.round(Math.abs(value) * 10 ** digits)) / 10 ** digits;

/** The Elo formula: the chance of the team with `points1`. 100 points more is 64%. */
function chance(points1: number, points2: number): number {
  return round(1 / (1 + 10 ** ((points2 - points1) / 400)), 4);
}

/** The middle 80% of the chances in the reruns, stretched to hold the chance itself. */
function likelyRange(team1: TeamStrength, team2: TeamStrength, draft: Record<Side, number>, now: number): [number, number] {
  const reruns = Math.min(team1.reruns.length, team2.reruns.length);
  const chances = Array.from({ length: reruns }, (_, i) => chance(team1.reruns[i] + draft[1], team2.reruns[i] + draft[2])).sort((a, b) => a - b);
  const tenth = Math.floor(reruns / 10);
  return [Math.min(chances[tenth], now), Math.max(chances[reruns - 1 - tenth], now)];
}

/** The strongest free heroes for every team whose next step is a pick. */
function suggestions(model: WinModel, steps: readonly DraftStep[], points: Record<Side, number>, now: number): Suggestion[] {
  const open = steps.filter((s) => s.heroId === undefined);
  const used = new Set(steps.map((s) => s.heroId));
  const best = Object.entries(model.heroPoints)
    .map(([id, heroPoints]) => ({ heroId: Number(id), heroPoints }))
    .filter((h) => !used.has(h.heroId))
    .sort((a, b) => b.heroPoints - a.heroPoints)
    .slice(0, MAX_SUGGESTIONS);

  return ([1, 2] as const).flatMap((team) => {
    const next = open.find((s) => s.team === team);
    if (next?.action !== "pick") return [];
    const other = team === 1 ? 2 : 1;
    const ownChance = team === 1 ? now : 1 - now;
    const items = best.map(({ heroId, heroPoints }) => {
      const after = chance(points[team] + heroPoints, points[other]);
      return { heroId, pTeamMap: after, delta: round(100 * (after - ownChance), 1) };
    });
    return [{ forTeam: team, when: next === open[0] ? ("now" as const) : ("next" as const), items }];
  });
}

/** The model's answer for two teams and a draft, done or half done. */
export function predictWith(model: WinModel, request: Pick<PredictRequest, "team1Id" | "team2Id" | "draft">): Prediction {
  const team1 = model.teams[request.team1Id] ?? NEW_TEAM;
  const team2 = model.teams[request.team2Id] ?? NEW_TEAM;
  const { steps } = request.draft;

  const draft: Record<Side, number> = { 1: 0, 2: 0 };
  const draftCurve = [{ step: 0, pTeam1Map: chance(team1.strength, team2.strength) }];
  for (const step of steps) {
    if (step.heroId === undefined) break;
    if (step.action === "pick") draft[step.team] += model.heroPoints[step.heroId] ?? 0;
    draftCurve.push({ step: step.step, pTeam1Map: chance(team1.strength + draft[1], team2.strength + draft[2]) });
  }

  const before = draftCurve[0].pTeam1Map;
  const now = draftCurve[draftCurve.length - 1].pTeam1Map;
  return {
    modelVersion: model.modelVersion,
    pTeam1Map: now,
    rangeTeam1Map: likelyRange(team1, team2, draft, now),
    beforeDraft: { pTeam1Map: before },
    reasons: [
      { label: "Player ratings", points: round(100 * (before - 0.5), 1) },
      { label: "Draft so far", points: round(100 * (now - before), 1) },
    ],
    dataCounts: { team1Maps: team1.maps, team2Maps: team2.maps, meetings: team1.meetings[request.team2Id] ?? 0 },
    draftCurve,
    suggestions: suggestions(model, steps, { 1: team1.strength + draft[1], 2: team2.strength + draft[2] }, now),
  };
}

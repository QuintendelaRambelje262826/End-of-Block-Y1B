/**
 * Predictions from Person C's JSON export, for when no live model service runs (build brief, section 4).
 * The export covers the recorded draft of each map, step by step; any other draft needs the live model.
 */
import type { ModelExport, Prediction, PredictRequest } from "./schemas";
import { mirrorPrediction } from "./prediction";

export function predictionFromExport(exp: ModelExport, req: PredictRequest): Prediction | undefined {
  for (const map of exp.maps) {
    if (map.mapNumber !== req.mapNumber) continue;
    const same = map.team1Id === req.team1Id && map.team2Id === req.team2Id;
    const flipped = map.team1Id === req.team2Id && map.team2Id === req.team1Id;
    if (!same && !flipped) continue;

    const done = req.draft.steps.flatMap((s) => (s.heroId === undefined ? [] : [s.heroId]));
    const k = done.length;
    if (k > map.heroIds.length || done.some((heroId, i) => heroId !== map.heroIds[i])) return undefined;

    const p = map.curve[k];
    const before = map.curve[0];
    const draftPoints = Math.round((p - before) * 100);
    const reasons = [...map.baseReasons, ...(k > 0 && draftPoints !== 0 ? [{ label: "Draft so far", points: draftPoints }] : [])].sort(
      (a, b) => Math.abs(b.points) - Math.abs(a.points),
    );
    const prediction: Prediction = {
      modelVersion: exp.modelVersion,
      pTeam1Map: p,
      rangeTeam1Map: k === map.heroIds.length ? map.rangeTeam1Map : undefined,
      beforeDraft: { pTeam1Map: before },
      reasons,
      dataCounts: map.dataCounts,
      draftCurve: map.curve.slice(0, k + 1).map((value, step) => ({ step, pTeam1Map: value })),
      suggestions: map.suggestions?.[String(k)],
    };
    // The export describes the match as recorded. Seen the other way round, every number mirrors.
    return flipped ? mirrorPrediction(prediction) : prediction;
  }
  return undefined;
}

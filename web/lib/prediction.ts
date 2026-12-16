/**
 * Helpers that turn a Prediction into what the page shows. Pure, unit tested.
 */
import type { Prediction } from "./schemas";
import { otherSide } from "./draft";
import { percentPair } from "./probability";

/** The same prediction with team 1 and team 2 swapped. Used to show a match the other way round. */
export function mirrorPrediction(p: Prediction): Prediction {
  return {
    ...p,
    pTeam1Map: 1 - p.pTeam1Map,
    rangeTeam1Map: p.rangeTeam1Map ? [1 - p.rangeTeam1Map[1], 1 - p.rangeTeam1Map[0]] : undefined,
    pTeam1Series: p.pTeam1Series === undefined ? undefined : 1 - p.pTeam1Series,
    beforeDraft: {
      pTeam1Map: 1 - p.beforeDraft.pTeam1Map,
      pTeam1Series: p.beforeDraft.pTeam1Series === undefined ? undefined : 1 - p.beforeDraft.pTeam1Series,
    },
    reasons: p.reasons.map((r) => ({ ...r, points: -r.points })),
    dataCounts: { team1Maps: p.dataCounts.team2Maps, team2Maps: p.dataCounts.team1Maps, meetings: p.dataCounts.meetings },
    draftCurve: p.draftCurve?.map((c) => ({ step: c.step, pTeam1Map: 1 - c.pTeam1Map })),
    suggestions: p.suggestions?.map((s) => ({ ...s, forTeam: otherSide(s.forTeam) })),
  };
}

export type Swing = { step: number; change: number };

/**
 * The step whose shown percentage moved the most. Ties go to the earliest step. Only swings of 2 points or more
 * are worth a label on the chart.
 */
export function biggestSwing(curve: readonly { step: number; pTeam1Map: number }[], minimum = 2): Swing | undefined {
  let best: Swing | undefined;
  for (let i = 1; i < curve.length; i++) {
    const change = percentPair(curve[i].pTeam1Map)[0] - percentPair(curve[i - 1].pTeam1Map)[0];
    if (Math.abs(change) >= minimum && (!best || Math.abs(change) > Math.abs(best.change))) best = { step: curve[i].step, change };
  }
  return best;
}

/** Reasons seen from the leading team: points toward the leader, biggest first. */
export function reasonsForLeader(p: Prediction, leader: 1 | 2): { label: string; points: number }[] {
  return p.reasons
    .map((r) => ({ label: r.label, points: leader === 1 ? r.points : -r.points }))
    .filter((r) => Math.round(r.points) !== 0)
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
}

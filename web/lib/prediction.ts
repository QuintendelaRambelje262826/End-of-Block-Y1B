/**
 * Helpers that turn a Prediction into what the page shows. Pure, unit tested.
 */
import type { Prediction } from "./schemas";
import { otherSide, type Side } from "./draft";
import { confidenceWord, frequencyPhrase, percentPair, seriesChanceWithCurrentMap, type BestOf } from "./probability";

/** A team needs this many DLNS maps before its numbers count as solid (build brief, section 10). */
export const LOW_DATA_MAPS = 5;
/** Below this many DLNS maps for either team, the site shows "Not enough data to call" instead of a number. */
export const TOO_LITTLE_MAPS = 3;

/** The team with the fewest DLNS maps, because it decides how much the chance is worth. */
export function fewestMaps({ dataCounts }: Pick<Prediction, "dataCounts">): { side: Side; maps: number } {
  const { team1Maps, team2Maps } = dataCounts;
  return team1Maps <= team2Maps ? { side: 1, maps: team1Maps } : { side: 2, maps: team2Maps };
}

export function tooLittleData(p: Pick<Prediction, "dataCounts">): boolean {
  return fewestMaps(p).maps < TOO_LITTLE_MAPS;
}

/** How many leading steps two drafts both have done, with the same heroes. */
export function sharedSteps(a: readonly { heroId?: number }[], b: readonly { heroId?: number }[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n].heroId !== undefined && a[n].heroId === b[n].heroId) n += 1;
  return n;
}

/** The same prediction with team 1 and team 2 swapped. Used to show a match the other way round. */
export function mirrorPrediction(p: Prediction): Prediction {
  return {
    ...p,
    pTeam1Map: 1 - p.pTeam1Map,
    rangeTeam1Map: [1 - p.rangeTeam1Map[1], 1 - p.rangeTeam1Map[0]],
    beforeDraft: { pTeam1Map: 1 - p.beforeDraft.pTeam1Map },
    reasons: p.reasons.map((r) => ({ ...r, points: -r.points })),
    dataCounts: { team1Maps: p.dataCounts.team2Maps, team2Maps: p.dataCounts.team1Maps, meetings: p.dataCounts.meetings },
    draftCurve: p.draftCurve.map((c) => ({ step: c.step, pTeam1Map: 1 - c.pTeam1Map })),
    suggestions: p.suggestions.map((s) => ({ ...s, forTeam: otherSide(s.forTeam) })),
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

/**
 * Reasons seen from the leading team, in whole points, biggest first. The biggest one takes up the rounding, so 50%
 * plus all reasons is exactly the chance on the page.
 */
export function reasonsForLeader(p: Pick<Prediction, "pTeam1Map" | "reasons">, leader: Side): { label: string; points: number }[] {
  const [biggest, ...others] = p.reasons
    .map((r) => ({ label: r.label, points: leader === 1 ? r.points : -r.points }))
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  if (!biggest) return [];
  const rounded = others.map((r) => ({ ...r, points: Math.round(r.points) }));
  const total = percentPair(p.pTeam1Map)[leader - 1] - 50;
  const rest = rounded.reduce((left, r) => left - r.points, total);
  return [{ ...biggest, points: rest }, ...rounded].filter((r) => r.points !== 0);
}

/**
 * Team 1's series chance from a prediction: the map being drafted at its own chance, later maps at the chance
 * before any draft (as on the Predict page).
 */
export function seriesChanceOf(p: Pick<Prediction, "pTeam1Map" | "beforeDraft">, bestOf: BestOf, score: readonly [number, number]): number {
  return seriesChanceWithCurrentMap({ pCurrentMap: p.pTeam1Map, pLaterMaps: p.beforeDraft.pTeam1Map, bestOf, score });
}

/**
 * What the model said about a finished map, next to what happened, in two sentences. `covered` is how many draft
 * steps the model's last chance had seen, `draftSteps` how many the map's recorded draft has: "after the draft"
 * is only written when the chance saw all of it. Chances of 55% or less are a coin flip, as on the Predict page.
 */
export function mapVerdict(args: { before: number; after: number; covered: number; draftSteps: number; winner: 1 | 2; names: readonly [string, string] }): string {
  const [b1, b2] = percentPair(args.before);
  const [a1, a2] = percentPair(args.after);
  const favouriteSide = a1 === a2 ? null : a1 > a2 ? 1 : 2;
  const favourite = args.names[(favouriteSide ?? 1) - 1];
  const favouritePct = favouriteSide === 2 ? a2 : a1;
  const winner = args.names[args.winner - 1];
  const winnerPct = args.winner === 1 ? a1 : a2;
  const when = args.covered === 0 ? "Before the draft" : args.covered >= args.draftSteps ? "After the draft" : `After ${args.covered} of ${args.draftSteps} draft steps`;
  let first: string;
  if (favouriteSide === null) first = `${when}, the model had the map even.`;
  else if (args.covered === 0) first = `${when}, the model gave ${favourite} ${favouritePct}%.`;
  else {
    const before = favouriteSide === 1 ? b1 : b2;
    const change = favouritePct > before ? `up from ${before}%` : favouritePct < before ? `down from ${before}%` : "the same as";
    first = `${when}, the model gave ${favourite} ${favouritePct}%, ${change} before the draft.`;
  }
  let second: string;
  if (favouriteSide === null || confidenceWord(favouritePct) === "coin flip") second = `That is a coin flip; ${winner} won.`;
  else if (favouriteSide === args.winner) second = `${winner} won, as the model expected.`;
  else second = `${winner} won as the underdog, with ${winnerPct}%: the model expects that about ${frequencyPhrase(winnerPct / 100, { one: "map", many: "maps" })}.`;
  return `${first} ${second}`;
}

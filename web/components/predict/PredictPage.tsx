import { PredictView } from "@/components/predict/PredictView";
import type { PredictData } from "@/components/predict/types";
import { TrackRecordPanel } from "@/components/TrackRecordPanel";
import { dataset } from "@/lib/data";
import { getHeroes, getRankedHeroStats, getRanks } from "@/lib/deadlock-api";
import { DEFAULT_ORDERS, formatOf, parsePickBanOrder } from "@/lib/draft";
import { predict, trackRecord } from "@/lib/model";
import { listTeams } from "@/lib/queries";
import type { MatchLite } from "@/lib/teams";

/**
 * The Predict page for one open match, or, without one, for the two highest-rated teams of one division. Shared
 * by / (the next match) and /predict/[id] (any open match).
 */
export async function PredictPage({ match, matches }: { match: MatchLite | undefined; matches: MatchLite[] }) {
  // With no open match, start from the best team and the next one of its division: a Shift is played per division.
  const teams = listTeams(dataset);
  const topTwo = teams.filter((t) => t.division === teams[0].division);
  const pair = match ? { a: match.team1Id, b: match.team2Id, flipped: false } : { a: topTwo[0].id, b: topTwo[1].id, flipped: false };
  const steps = match?.currentMap?.steps ?? parsePickBanOrder(DEFAULT_ORDERS["3-ban"]);
  const bestOf = match?.bestOf ?? 3;

  const [heroes, ranks, heroStatsRanked, record, outcome] = await Promise.all([
    getHeroes(),
    getRanks(),
    getRankedHeroStats(),
    trackRecord(),
    predict(
      { matchId: match?.id, team1Id: pair.a, team2Id: pair.b, bestOf, mapNumber: match?.currentMap?.mapNumber ?? 1, draft: { format: formatOf(steps), steps } },
      { revalidate: 300 },
    ),
  ]);

  const data: PredictData = {
    teams: [...dataset.teams].sort((a, b) => a.name.localeCompare(b.name)),
    // The draft fingerprints are for the team pages; leave them out of what the browser downloads.
    teamStats: Object.fromEntries(Object.entries(dataset.teamStats).map(([id, { draft, ...stats }]) => [id, stats])),
    players: dataset.players,
    matches,
    heroes,
    ranks,
    heroStatsDlns: dataset.heroStats,
    heroStatsRanked,
    trackRecord: record,
    initial: {
      matchId: match?.id,
      pair,
      steps,
      bestOf,
      prediction: outcome.ok ? outcome.prediction : null,
      error: outcome.ok ? null : outcome.reason,
    },
  };

  return <PredictView data={data} trackRecordSlot={<TrackRecordPanel record={record} />} />;
}

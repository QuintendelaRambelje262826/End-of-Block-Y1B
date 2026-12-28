import { PredictView } from "@/components/predict/PredictView";
import type { PredictData } from "@/components/predict/types";
import { TrackRecordPanel } from "@/components/TrackRecordPanel";
import { dataset, matchesLite, modelExport } from "@/lib/data";
import { getHeroes, getRankedHeroStats, getRanks } from "@/lib/deadlock-api";
import { emptyDraft, formatOf } from "@/lib/draft";
import { predict } from "@/lib/model";
import { divisionTables, listTeams } from "@/lib/queries";
import type { MatchLite } from "@/lib/teams";

/** The two teams to start with when there is no open match: the best team and the next one of its division. */
function bestPair(): [string, string] {
  const best = listTeams(dataset)[0];
  const rivals = divisionTables(dataset).find((d) => d.division === best.division)?.teams ?? [];
  const next = rivals[1] ?? listTeams(dataset)[1];
  return [best.id, next.id];
}

/** The Predict page for one open match, or a what-if between two teams. Shared by / and /predict/[id]. */
export async function PredictPage({ match }: { match: MatchLite | undefined }) {
  const [a, b] = match ? [match.team1Id, match.team2Id] : bestPair();
  const steps = match?.currentMap?.steps ?? emptyDraft("3-ban");
  const bestOf = match?.bestOf ?? 3;

  const [heroes, ranks, heroStatsRanked, prediction] = await Promise.all([
    getHeroes(),
    getRanks(),
    getRankedHeroStats(),
    predict({ matchId: match?.id, team1Id: a, team2Id: b, bestOf, mapNumber: match?.currentMap?.mapNumber ?? 1, draft: { format: formatOf(steps), steps } }),
  ]);

  const data: PredictData = {
    teams: dataset.teams.toSorted((x, y) => x.name.localeCompare(y.name)),
    // The draft fingerprints are for the team pages; leave them out of what the browser downloads.
    teamStats: Object.fromEntries(Object.entries(dataset.teamStats).map(([id, { draft, ...stats }]) => [id, stats])),
    players: dataset.players,
    matches: matchesLite(),
    heroes,
    ranks,
    heroStatsDlns: dataset.heroStats,
    heroStatsRanked,
    trackRecord: modelExport.trackRecord,
    initial: { matchId: match?.id, pair: { a, b, flipped: false }, steps, bestOf, prediction },
  };

  return <PredictView data={data} trackRecordSlot={<TrackRecordPanel record={modelExport.trackRecord} />} />;
}

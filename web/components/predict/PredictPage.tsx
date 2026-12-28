import { PredictView } from "@/components/predict/PredictView";
import type { PredictData } from "@/components/predict/types";
import { TrackRecordPanel } from "@/components/TrackRecordPanel";
import { dataset, matchesLite, modelExport } from "@/lib/data";
import { getHeroes, getRankedHeroStats, getRanks } from "@/lib/deadlock-api";
import { emptyDraft, formatOf } from "@/lib/draft";
import { predict } from "@/lib/model";
import { bestPair } from "@/lib/queries";
import type { MatchLite } from "@/lib/teams";

/** The Predict page for one open match, or a what-if between two teams. Shared by / and /predict/[id]. */
export async function PredictPage({ match }: { match: MatchLite | undefined }) {
  const [a, b] = match ? [match.team1Id, match.team2Id] : bestPair(dataset);
  const steps = match?.currentMap?.steps ?? emptyDraft("3-ban");
  const bestOf = match?.bestOf ?? 3;

  const prediction = predict({ team1Id: a, team2Id: b, draft: { format: formatOf(steps), steps } });
  const [heroes, ranks, heroStatsRanked] = await Promise.all([getHeroes(), getRanks(), getRankedHeroStats()]);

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

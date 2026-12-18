import Link from "next/link";
import { TeamSwatch } from "@/components/marks";
import { OFFLINE_TEXT, SplitBar } from "@/components/predict/WinChanceCard";
import { doneCount } from "@/lib/draft";
import type { PredictOutcome } from "@/lib/model";
import { LOW_DATA_MAPS, seriesChanceOf, tooLittleData } from "@/lib/prediction";
import { mapConfidenceLine, percentPair, seriesHeadline } from "@/lib/probability";
import type { Team } from "@/lib/schemas";
import type { MatchLite } from "@/lib/teams";

/**
 * The win chance of an open match in a few lines, for the team and match pages: the series chance, the map being
 * drafted, and the way into the full prediction on the Predict page. Team 1 and team 2 are the match's.
 */
export function ChanceSummary({ match, team1, team2, outcome }: { match: MatchLite; team1: Team; team2: Team; outcome: PredictOutcome }) {
  const predictLink = (
    <p>
      <Link href={`/predict/${match.id}`}>Open the draft and the full prediction on the Predict page</Link>
    </p>
  );
  if (!outcome.ok) {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-semibold">{OFFLINE_TEXT[outcome.reason].title}</p>
        {predictLink}
      </div>
    );
  }
  const p = outcome.prediction;
  if (tooLittleData(p)) {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-semibold">Not enough DLNS data to call this match yet.</p>
        {predictLink}
      </div>
    );
  }
  const counts = p.dataCounts;
  const fewest = counts.team1Maps <= counts.team2Maps ? { team: team1, maps: counts.team1Maps } : { team: team2, maps: counts.team2Maps };
  const score = match.score ?? ([0, 0] as const);
  const [s1, s2] = percentPair(seriesChanceOf(p, match.bestOf, score));
  const [m1, m2] = percentPair(p.pTeam1Map);
  const favourite = s1 >= s2 ? { team: team1, pct: s1 } : { team: team2, pct: s2 };
  const mapFavourite = m1 >= m2 ? { team: team1, pct: m1 } : { team: team2, pct: m2 };
  const map = match.currentMap;
  const done = map ? doneCount(map.steps) : 0;
  const draftState = !map ? "" : done === 0 ? "before the draft" : done === map.steps.length ? "after the draft" : `after ${done} of ${map.steps.length} draft steps`;
  return (
    <div className="flex flex-col gap-3">
      {fewest.maps < LOW_DATA_MAPS ? (
        // The same caveat as the Predict page's card (build brief, section 10).
        <p className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-line px-2 py-0.5 text-meta font-semibold">Low data</span>
          <span className="text-muted">
            {fewest.team.name} have only {fewest.maps} DLNS {fewest.maps === 1 ? "map" : "maps"}, so treat this as a rough guess.
          </span>
        </p>
      ) : null}
      <div className="flex items-end justify-between gap-4">
        <span className="flex flex-col leading-tight">
          <span className="inline-flex items-center gap-1.5 text-meta text-muted">
            <TeamSwatch side={1} />
            {team1.name}
          </span>
          <span className="text-number font-bold tabular-nums">{s1}%</span>
        </span>
        <span className="hidden pb-1 text-center text-meta text-muted sm:block">chance to win the series, best of {match.bestOf}</span>
        <span className="flex flex-col items-end leading-tight">
          <span className="inline-flex items-center gap-1.5 text-meta text-muted">
            {team2.name}
            <TeamSwatch side={2} />
          </span>
          <span className="text-number font-bold tabular-nums">{s2}%</span>
        </span>
      </div>
      <SplitBar left={s1} height="h-2.5" label={`Series win chance: ${team1.name} ${s1} percent, ${team2.name} ${s2} percent`} />
      <p className="text-meta text-muted sm:hidden">Chance to win the series, best of {match.bestOf}.</p>
      <p className="font-semibold">{seriesHeadline(favourite.team.name, favourite.pct)}</p>
      {map ? (
        <p className="text-muted">
          Map {map.mapNumber}, {draftState}: {team1.name} {m1}%, {team2.name} {m2}%. {mapConfidenceLine(mapFavourite.team.name, mapFavourite.pct)}
        </p>
      ) : null}
      {predictLink}
    </div>
  );
}

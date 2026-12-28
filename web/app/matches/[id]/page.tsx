import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PercentPair, SplitBar } from "@/components/chance";
import { ChanceSummary } from "@/components/ChanceSummary";
import { LocalTime } from "@/components/LocalTime";
import { TeamBadge } from "@/components/marks";
import { SampleNotice } from "@/components/PageIntro";
import { TeamDraft } from "@/components/predict/DraftBoard";
import { TeamComparison } from "@/components/predict/TeamPanels";
import { dataset, modelExport } from "@/lib/data";
import { getHeroes, getRanks, type Hero } from "@/lib/deadlock-api";
import { currentStep, doneCount, draftState, type Side } from "@/lib/draft";
import { capitalise } from "@/lib/format";
import { predictMatch } from "@/lib/model";
import { TOO_LITTLE_MAPS, mapVerdict } from "@/lib/prediction";
import { percentPair } from "@/lib/probability";
import { getMatch, testSetChance, type MapChance } from "@/lib/queries";
import type { MapResult, Match, Team } from "@/lib/schemas";
import { isFinished, liteWithCurrentMap, type MatchLite } from "@/lib/teams";

export const revalidate = 3600;
export const dynamicParams = false;

type Teams = readonly [Team, Team];
const teamsById = new Map(dataset.teams.map((t) => [t.id, t]));
const teamsOf = (match: Match): Teams => [teamsById.get(match.team1Id)!, teamsById.get(match.team2Id)!];

export function generateStaticParams() {
  return dataset.matches.map((m) => ({ id: m.id }));
}

export async function generateMetadata({ params }: PageProps<"/matches/[id]">): Promise<Metadata> {
  const { id } = await params;
  const match = dataset.matches.find((m) => m.id === id);
  if (!match) return { title: "Match" };
  const [team1, team2] = teamsOf(match);
  return { title: `${team1.name} vs ${team2.name}, ${match.shift}` };
}

function TeamName({ side, team }: { side: Side; team: Team }) {
  return (
    <>
      <TeamBadge code={team.code} side={side} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-meta text-muted">Team {side}</span>
        <Link href={`/teams/${team.id}`} className="text-title font-semibold">
          {team.name}
        </Link>
      </span>
    </>
  );
}

/** Phones: one row per team with its maps. Wider: team 1, the score, team 2. */
function Scoreboard({ teams, score }: { teams: Teams; score: readonly [number, number] }) {
  return (
    <>
      <div className="flex flex-col gap-3 sm:hidden">
        {([1, 2] as const).map((side) => (
          <div key={side} className="flex min-w-0 items-center gap-3">
            <TeamName side={side} team={teams[side - 1]} />
            <span className="ml-auto text-number leading-none font-bold tabular-nums">
              <span className="sr-only">maps won: </span>
              {score[side - 1]}
            </span>
          </div>
        ))}
      </div>
      <div className="hidden grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 sm:grid">
        <div className="flex min-w-0 items-center gap-3">
          <TeamName side={1} team={teams[0]} />
        </div>
        <span className="text-number leading-none font-bold tabular-nums">
          <span className="sr-only">Score: </span>
          {score[0]}-{score[1]}
        </span>
        <div className="flex min-w-0 flex-row-reverse items-center gap-3 text-right">
          <TeamName side={2} team={teams[1]} />
        </div>
      </div>
    </>
  );
}

/** One sentence on where the match stands: the result, the series so far, or that it has not started. */
function statusLine(match: MatchLite, teams: Teams): string {
  const [maps1, maps2] = match.score ?? [0, 0];
  if (isFinished(match)) return `${teams[maps1 > maps2 ? 0 : 1].name} won ${Math.max(maps1, maps2)}-${Math.min(maps1, maps2)}.`;
  const map = match.currentMap;
  if (!map || (maps1 + maps2 === 0 && doneCount(map.steps) === 0)) return "Not started yet.";
  return `Series ${maps1} to ${maps2}, map ${map.mapNumber} of ${match.bestOf}, ${draftState(map.steps)}.`;
}

/** What the model said about a finished map before it was played, next to what happened. */
function ModelVerdict({ chance, map, teams }: { chance: MapChance; map: MapResult & { winner: Side }; teams: Teams }) {
  const percents = percentPair(chance.after);
  return (
    <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
      <h3 className="text-body font-semibold">The model&apos;s chance</h3>
      <PercentPair teams={teams} percents={percents} className="text-number" />
      <SplitBar left={percents[0]} height="h-2.5" />
      <p>{mapVerdict({ ...chance, draftSteps: map.steps.length, winner: map.winner, names: [teams[0].name, teams[1].name] })}</p>
      <p className="text-meta text-muted">
        This chance uses only what was known 24 hours before the match. <Link href="/track-record">How often the model is right</Link>
      </p>
    </div>
  );
}

/** Says so when the score counts more maps than the data has, for example after a forfeit. */
function missingMaps({ score, maps }: Match): string {
  const total = (score?.[0] ?? 0) + (score?.[1] ?? 0);
  const missing = total - maps.length;
  if (missing <= 0) return "";
  if (maps.length === 0) return "The maps of this match are not in the data, only its score.";
  return `The data has ${maps.length} of the ${total} maps in this score. The ${missing === 1 ? "other was" : "others were"} given up or not recorded.`;
}

function MapSection({ map, match, teams, isCurrent, heroesById }: { map: MapResult; match: Match; teams: Teams; isCurrent: boolean; heroesById: Map<number, Hero> }) {
  const { mapNumber, steps, winner } = map;
  const chance = winner && testSetChance(modelExport, match, mapNumber);
  const facts = [
    winner ? `${teams[winner - 1].name} won.` : isCurrent ? `${capitalise(draftState(steps))}.` : "",
    steps.length > 0 ? `${steps.filter((s) => s.action === "ban").length / 2} bans per team, ${steps.length} steps.` : "",
  ];
  const result = (side: Side) => {
    if (!winner) return undefined;
    return winner === side ? <span className="font-semibold text-ink">Won map {mapNumber}</span> : `Lost map ${mapNumber}`;
  };
  return (
    <section aria-labelledby={`map-${mapNumber}-h`} className="section-x flex flex-col gap-6 rounded bg-surface py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id={`map-${mapNumber}-h`} className="text-title font-semibold">
          Map {mapNumber}
        </h2>
        <p className="text-muted">{facts.filter(Boolean).join(" ")}</p>
      </div>
      {winner && chance ? <ModelVerdict chance={chance} map={{ ...map, winner }} teams={teams} /> : null}
      {steps.length > 0 ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 board:grid-cols-2">
          {([1, 2] as const).map((side) => (
            <TeamDraft key={side} side={side} team={teams[side - 1]} steps={steps} current={isCurrent ? currentStep(steps) : undefined} heroesById={heroesById} note={result(side)} />
          ))}
        </div>
      ) : (
        <p className="text-muted">
          {chance ? "The bans and the pick order of this map are not in the data. The model only saw which heroes both teams played." : "The draft of this map is not in the data."}
        </p>
      )}
    </section>
  );
}

export default async function MatchPage({ params }: PageProps<"/matches/[id]">) {
  const { id } = await params;
  const detail = getMatch(dataset, id);
  if (!detail) notFound();
  const { match, headToHead } = detail;
  const teams = teamsOf(match);
  const finished = isFinished(match);
  const live = liteWithCurrentMap(match);
  const maps = match.maps.toSorted((a, b) => a.mapNumber - b.mapNumber);
  const tested = maps.some((map) => testSetChance(modelExport, match, map.mapNumber));
  const { testPeriod } = modelExport.trackRecord;
  const prediction = finished ? null : predictMatch(live);
  const [heroes, ranks] = await Promise.all([getHeroes(), getRanks()]);
  const heroesById = new Map(heroes.map((h) => [h.id, h]));

  return (
    <>
      <section aria-labelledby="page-h" className="section-x-sm flex flex-col gap-5 rounded bg-surface py-6">
        <div className="flex flex-col gap-1">
          <h1 id="page-h" className="text-number font-bold leading-tight">
            {teams[0].name} vs {teams[1].name}
          </h1>
          <p className="text-muted">
            {match.division}, {match.shift}, {match.round}. <LocalTime iso={match.start} />. Best of {match.bestOf}.
          </p>
        </div>
        <Scoreboard teams={teams} score={match.score ?? [0, 0]} />
        <p className="text-title font-semibold">{statusLine(live, teams)}</p>
        {finished && missingMaps(match) ? <p className="text-muted">{missingMaps(match)}</p> : null}
        {finished && maps.some((map) => map.steps.length > 0) ? (
          <p className="text-muted">Liquipedia gives the order of each team&apos;s bans and picks, but not which team began. That is our estimate.</p>
        ) : null}
        {finished && maps.length > 0 && !tested ? (
          <p className="text-muted">
            The model&apos;s chance is not shown here, because this match is not in the model&apos;s test. The test has the maps from {testPeriod} with known picks,
            where both teams had played at least {TOO_LITTLE_MAPS} DLNS maps 24 hours before the match. <Link href="/track-record">How the test works</Link>
          </p>
        ) : null}
        <SampleNotice />
      </section>

      {prediction ? (
        <section aria-labelledby="chance-h" className="section-x-sm flex flex-col gap-4 rounded bg-surface py-6">
          <h2 id="chance-h" className="text-title font-semibold">
            Who wins the series
          </h2>
          <ChanceSummary match={live} team1={teams[0]} team2={teams[1]} prediction={prediction} />
        </section>
      ) : null}

      {maps.map((map) => (
        <MapSection key={map.mapNumber} map={map} match={match} teams={teams} isCurrent={live.currentMap?.mapNumber === map.mapNumber} heroesById={heroesById} />
      ))}

      <TeamComparison
        team1={teams[0]}
        team2={teams[1]}
        stats1={dataset.teamStats[match.team1Id]}
        stats2={dataset.teamStats[match.team2Id]}
        players={dataset.players}
        ranks={ranks}
        h2h={headToHead}
        beforeMatch={finished}
      />
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChanceSummary } from "@/components/ChanceSummary";
import { LocalTime } from "@/components/LocalTime";
import { TeamBadge, type Side } from "@/components/marks";
import { SampleNotice } from "@/components/PageIntro";
import { TeamDraft } from "@/components/predict/DraftBoard";
import { TeamComparison } from "@/components/predict/TeamPanels";
import { SplitBar } from "@/components/predict/WinChanceCard";
import { dataset, modelExport } from "@/lib/data";
import { getHeroes, getRanks } from "@/lib/deadlock-api";
import { currentStep, doneCount, formatOf } from "@/lib/draft";
import { predict } from "@/lib/model";
import { percentPair, frequencyPhrase } from "@/lib/probability";
import { getMatch, lite, testSetChance, type MapChance } from "@/lib/queries";
import type { Team } from "@/lib/schemas";
import { currentMapOf, isFinished } from "@/lib/teams";

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return dataset.matches.map((m) => ({ id: m.id }));
}

const teamName = (id: string) => dataset.teams.find((t) => t.id === id)?.name ?? id;

export async function generateMetadata({ params }: PageProps<"/matches/[id]">): Promise<Metadata> {
  const { id } = await params;
  const match = dataset.matches.find((m) => m.id === id);
  return { title: match ? `${teamName(match.team1Id)} vs ${teamName(match.team2Id)}, ${match.shift}` : "Match" };
}

/**
 * The model's chance next to what happened, for a finished map. Only test-set maps show a chance: on a map the
 * model learned from, its chance would flatter it.
 */
function ModelVerdict({ chance, winner, team1, team2 }: { chance: MapChance | undefined; winner: Side; team1: Team; team2: Team }) {
  if (!chance) {
    return (
      <p className="text-muted">
        No model chance for this map: it is not in the model&apos;s test set, and the model is only judged on maps it never saw while learning.
      </p>
    );
  }
  const [b1, b2] = percentPair(chance.before);
  const [a1, a2] = percentPair(chance.after);
  const winnerTeam = winner === 1 ? team1 : team2;
  const favouriteSide: Side | null = a1 === a2 ? null : a1 > a2 ? 1 : 2;
  const favourite = favouriteSide === 1 ? team1 : team2;
  const winnerPct = winner === 1 ? a1 : a2;
  const favouritePct = favouriteSide === 1 ? a1 : a2;
  const before = favouriteSide === 1 ? b1 : b2;
  const change = favouritePct > before ? `up from ${before}%` : favouritePct < before ? `down from ${before}%` : "the same as";
  const drafted =
    favouriteSide === null
      ? "After the draft, the model had the map even."
      : `After the draft, the model gave ${favourite.name} ${favouritePct}%, ${change} before it.`;
  let verdict: string;
  if (favouriteSide === null) verdict = `The model called it a coin flip; ${winnerTeam.name} won.`;
  else if (favouriteSide === winner) verdict = `${winnerTeam.name} won, as the model expected.`;
  else verdict = `${winnerTeam.name} won as the underdog, with ${winnerPct}%: the model expects that about ${frequencyPhrase(winnerPct / 100, { one: "map", many: "maps" })}.`;
  return (
    <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
      <h3 className="text-body font-semibold">The model&apos;s chance</h3>
      <div className="flex justify-between text-number font-bold leading-none tabular-nums">
        <span>
          <span className="sr-only">{team1.name} </span>
          {a1}%
        </span>
        <span>
          <span className="sr-only">{team2.name} </span>
          {a2}%
        </span>
      </div>
      <SplitBar left={a1} height="h-2.5" />
      <p>
        {drafted} {verdict}
      </p>
      <p className="text-meta text-muted">
        A test-set map: the model never saw it while learning. <Link href="/track-record">How often the model is right</Link>
      </p>
    </div>
  );
}

export default async function MatchPage({ params }: PageProps<"/matches/[id]">) {
  const { id } = await params;
  const detail = getMatch(dataset, id);
  if (!detail) notFound();
  const { match, headToHead } = detail;
  const team1 = dataset.teams.find((t) => t.id === match.team1Id)!;
  const team2 = dataset.teams.find((t) => t.id === match.team2Id)!;
  const finished = isFinished(match);
  const current = currentMapOf(match);
  const open = current ? { ...lite(match), currentMap: current } : undefined;

  const [heroes, ranks, outcome] = await Promise.all([
    getHeroes(),
    getRanks(),
    open && current
      ? predict(
          { matchId: match.id, team1Id: match.team1Id, team2Id: match.team2Id, bestOf: match.bestOf, mapNumber: current.mapNumber, draft: { format: formatOf(current.steps), steps: current.steps } },
          { revalidate: 300 },
        )
      : null,
  ]);
  const heroesById = new Map(heroes.map((h) => [h.id, h]));
  const score = match.score ?? [0, 0];
  const winner: Side | null = finished ? (score[0] > score[1] ? 1 : 2) : null;
  const maps = [...match.maps].sort((a, b) => a.mapNumber - b.mapNumber);
  const doneSteps = current ? doneCount(current.steps) : 0;
  const draftState = !current ? "" : doneSteps === 0 ? "draft not started" : doneSteps === current.steps.length ? "draft complete" : "draft in progress";

  const side = (s: Side, team: Team, stacked = false) => (
    <div className={`flex min-w-0 items-center gap-3 ${s === 2 && !stacked ? "flex-row-reverse text-right" : ""}`}>
      <TeamBadge code={team.code} side={s} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-meta text-muted">Team {s}</span>
        <Link href={`/teams/${team.id}`} className="text-title font-semibold">
          {team.name}
        </Link>
      </span>
    </div>
  );

  return (
    <>
      <section aria-labelledby="page-h" className="section-x-sm flex flex-col gap-5 rounded bg-surface py-6">
        <div className="flex flex-col gap-1">
          <h1 id="page-h" className="text-number font-bold leading-tight">
            {team1.name} vs {team2.name}
          </h1>
          <p className="text-muted">
            {match.division} division, {match.shift}, {match.round}. <LocalTime iso={match.start} />. Best of {match.bestOf}.
            {match.slmnUrl ? (
              <>
                {" "}
                <a href={match.slmnUrl}>Match page on SLMN.GG</a>
              </>
            ) : null}
          </p>
        </div>
        {/* Phones: one row per team with its maps, like a scoreboard. Wider: team 1, the score, team 2. */}
        <div className="flex flex-col gap-3 sm:hidden">
          {([1, 2] as const).map((s) => (
            <div key={s} className="flex items-center gap-4">
              {side(s, s === 1 ? team1 : team2, true)}
              <span className="ml-auto text-number leading-none font-bold tabular-nums">
                <span className="sr-only">maps won: </span>
                {score[s - 1]}
              </span>
            </div>
          ))}
        </div>
        <div className="hidden grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 sm:grid">
          {side(1, team1)}
          <span className="text-series leading-none font-bold tabular-nums">
            <span className="sr-only">Score: </span>
            {score[0]}-{score[1]}
          </span>
          {side(2, team2)}
        </div>
        <p className="text-title font-semibold">
          {winner
            ? `${(winner === 1 ? team1 : team2).name} won ${Math.max(score[0], score[1])}-${Math.min(score[0], score[1])}.`
            : current
              ? `Series ${score[0]} to ${score[1]}, map ${current.mapNumber} of ${match.bestOf}, ${draftState}.`
              : "Not played yet."}
        </p>
        <SampleNotice />
      </section>

      {open && outcome ? (
        <section aria-labelledby="chance-h" className="section-x-sm flex flex-col gap-4 rounded bg-surface py-6">
          <h2 id="chance-h" className="text-title font-semibold">
            Who wins the series
          </h2>
          <ChanceSummary match={open} team1={team1} team2={team2} outcome={outcome} />
        </section>
      ) : null}

      {maps.map((map) => {
        const isCurrent = current?.mapNumber === map.mapNumber;
        const bans = map.steps.filter((s) => s.action === "ban").length / 2;
        const winnerTeam = map.winner ? (map.winner === 1 ? team1 : team2) : undefined;
        const note = (s: Side) =>
          map.winner === undefined ? undefined : map.winner === s ? <span className="font-semibold text-ink">Won map {map.mapNumber}</span> : `Lost map ${map.mapNumber}`;
        return (
          <section key={map.mapNumber} aria-labelledby={`map-${map.mapNumber}-h`} className="section-x flex flex-col gap-6 rounded bg-surface py-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 id={`map-${map.mapNumber}-h`} className="text-title font-semibold">
                Map {map.mapNumber}
              </h2>
              <p className="text-muted">
                {winnerTeam ? `${winnerTeam.name} won. ` : isCurrent ? "Being drafted now. " : ""}
                {map.steps.length > 0 ? `${bans} bans per team, ${map.steps.length} steps.` : ""}
              </p>
            </div>
            {map.winner ? <ModelVerdict chance={testSetChance(modelExport, match, map.mapNumber)} winner={map.winner} team1={team1} team2={team2} /> : null}
            {map.steps.length > 0 ? (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 board:grid-cols-2">
                <TeamDraft side={1} team={team1} steps={map.steps} current={isCurrent ? currentStep(map.steps) : undefined} heroesById={heroesById} note={note(1)} />
                <TeamDraft side={2} team={team2} steps={map.steps} current={isCurrent ? currentStep(map.steps) : undefined} heroesById={heroesById} note={note(2)} />
              </div>
            ) : (
              <p className="text-muted">No draft recorded for this map.</p>
            )}
          </section>
        );
      })}

      <TeamComparison
        team1={team1}
        team2={team2}
        stats1={dataset.teamStats[team1.id]}
        stats2={dataset.teamStats[team2.id]}
        players={dataset.players}
        ranks={ranks}
        h2h={headToHead}
      />
    </>
  );
}

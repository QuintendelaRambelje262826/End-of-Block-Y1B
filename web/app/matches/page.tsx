import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";
import { TeamSwatch } from "@/components/marks";
import { PageIntro } from "@/components/PageIntro";
import { dataset } from "@/lib/data";
import { formatDay, plural } from "@/lib/format";
import { listMatches } from "@/lib/queries";
import type { Team } from "@/lib/schemas";
import type { MatchLite } from "@/lib/teams";

export const metadata: Metadata = { title: "Matches" };

/** One match as a row that opens its match page: team 1 left, the score, team 2 right. */
function MatchRow({ match, teamsById }: { match: MatchLite; teamsById: Map<string, Team> }) {
  const team1 = teamsById.get(match.team1Id);
  const team2 = teamsById.get(match.team2Id);
  const score = match.score;
  const finished = score && Math.max(score[0], score[1]) === (match.bestOf + 1) / 2;
  const winner = finished ? (score[0] > score[1] ? 1 : 2) : null;
  const tone = (side: 1 | 2) => (winner === null ? "font-semibold text-ink" : winner === side ? "font-semibold text-ink" : "text-muted");
  return (
    <li>
      <Link
        href={`/matches/${match.id}`}
        className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 rounded px-2 py-2.5 no-underline hover:bg-raised sm:gap-x-5"
      >
        <span className={`flex min-w-0 items-center gap-2 ${tone(1)}`}>
          <TeamSwatch side={1} />
          <span className="min-w-0 break-words">{team1?.name ?? match.team1Id}</span>
        </span>
        <span className="text-center font-semibold text-ink tabular-nums">
          {finished ? `${score[0]}-${score[1]}` : "vs"}
        </span>
        <span className={`flex min-w-0 items-center justify-end gap-2 text-right ${tone(2)}`}>
          <span className="min-w-0 break-words">{team2?.name ?? match.team2Id}</span>
          <TeamSwatch side={2} />
        </span>
        <span className="col-span-3 text-center text-meta text-muted">
          {winner ? <span className="sr-only">{(winner === 1 ? team1 : team2)?.name} won. </span> : null}
          {match.division}, {match.round}, best of {match.bestOf}
        </span>
      </Link>
    </li>
  );
}

export default function MatchesPage() {
  const teamsById = new Map(dataset.teams.map((t) => [t.id, t]));
  const upcoming = listMatches(dataset, "upcoming");
  const finished = listMatches(dataset, "finished");
  // Results by Shift, newest first; a Shift is one evening of DLNS.
  const shifts: { shift: string; start: string; matches: MatchLite[] }[] = [];
  for (const m of finished) {
    const group = shifts.find((s) => s.shift === m.shift);
    if (group) group.matches.push(m);
    else shifts.push({ shift: m.shift, start: m.start, matches: [m] });
  }
  for (const group of shifts) group.start = group.matches.reduce((first, m) => (m.start < first ? m.start : first), group.start);

  return (
    <>
      <PageIntro title="Matches">
        <p>Every DLNS match in the data. Each one opens its match page: the drafts of every map, who won, and the model&apos;s chance.</p>
      </PageIntro>

      <section aria-labelledby="upcoming-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
        <h2 id="upcoming-h" className="text-title font-semibold">
          Coming up
        </h2>
        {upcoming.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {upcoming.map((m) => (
              <li key={m.id} className="flex flex-col gap-1">
                <p className="text-muted">
                  {m.shift}, <LocalTime iso={m.start} />
                </p>
                <ul>
                  <MatchRow match={m} teamsById={teamsById} />
                </ul>
                <p>
                  <Link href={`/predict/${m.id}`}>Win chance and draft on the Predict page</Link>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">No upcoming matches in the data.</p>
        )}
      </section>

      <section aria-labelledby="results-h" className="section-x-sm flex flex-col gap-5 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="results-h" className="text-title font-semibold">
            Results
          </h2>
          {finished.length > 0 ? <p className="text-muted">{plural(finished.length, "match", "matches")}, newest first. The winner is in bold.</p> : null}
        </div>
        {shifts.map((group) => (
          <div key={group.shift} className="flex flex-col gap-1">
            <h3 className="flex flex-wrap items-baseline gap-x-2 border-b border-line pb-2 text-body font-semibold">
              {group.shift}
              <span className="font-normal text-muted">{formatDay(group.start)}</span>
            </h3>
            <ul className="flex flex-col">
              {group.matches.map((m) => (
                <MatchRow key={m.id} match={m} teamsById={teamsById} />
              ))}
            </ul>
          </div>
        ))}
        {finished.length === 0 ? <p className="text-muted">No finished matches yet.</p> : null}
      </section>
    </>
  );
}

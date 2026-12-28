import type { Metadata } from "next";
import Link from "next/link";
import { LocalDay, LocalTime } from "@/components/LocalTime";
import { TeamSwatch } from "@/components/marks";
import { PageIntro } from "@/components/PageIntro";
import { dataset } from "@/lib/data";
import { plural } from "@/lib/format";
import { listMatches, resultsByShift, type ShiftResults } from "@/lib/queries";
import { isFinished, type MatchLite } from "@/lib/teams";

export const metadata: Metadata = { title: "Matches" };

const teamNames = new Map(dataset.teams.map((t) => [t.id, t.name]));

/** One match as a link to its page: team 1 left, the score, team 2 right. The winner is in bold. */
function MatchRow({ match }: { match: MatchLite }) {
  const [maps1, maps2] = match.score ?? [0, 0];
  const winner = !isFinished(match) ? null : maps1 > maps2 ? 1 : 2;
  const name = (side: 1 | 2) => {
    const lost = winner !== null && winner !== side;
    return (
      <span className={`flex min-w-0 items-center gap-2 ${side === 2 ? "flex-row-reverse text-right" : ""} ${lost ? "text-muted" : "font-semibold text-ink"}`}>
        <TeamSwatch side={side} />
        <span className="min-w-0 break-words">{teamNames.get(side === 1 ? match.team1Id : match.team2Id)}</span>
      </span>
    );
  };
  return (
    <li>
      <Link
        href={`/matches/${match.id}`}
        className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 rounded px-2 py-2.5 no-underline hover:bg-raised sm:gap-x-5"
      >
        {name(1)}
        <span className="text-center font-semibold text-ink tabular-nums">{winner ? `${maps1}-${maps2}` : "vs"}</span>
        {name(2)}
        <span className="col-span-3 text-center text-meta text-muted">
          {winner ? (
            <>
              <span className="sr-only">{teamNames.get(winner === 1 ? match.team1Id : match.team2Id)} won. </span>
              <LocalDay iso={match.start} />,{" "}
            </>
          ) : null}
          {match.division}, {match.round}, best of {match.bestOf}
        </span>
      </Link>
    </li>
  );
}

function Shifts({ shifts }: { shifts: ShiftResults[] }) {
  return shifts.map(({ shift, matches }) => (
    <div key={shift} className="flex flex-col gap-1">
      <h3 className="border-b border-line pb-2 text-body font-semibold">{shift}</h3>
      <ul className="flex flex-col">
        {matches.map((m) => (
          <MatchRow key={m.id} match={m} />
        ))}
      </ul>
    </div>
  ));
}

const countMatches = (shifts: ShiftResults[]) => plural(shifts.reduce((sum, s) => sum + s.matches.length, 0), "match", "matches");

export default function MatchesPage() {
  const upcoming = listMatches(dataset, "upcoming");
  const { season, earlier } = resultsByShift(dataset);
  return (
    <>
      <PageIntro title="Matches">
        <p>
          Every DLNS match in the data. Each one opens its match page, with who won every map, the drafts we have, and the model&apos;s chance if the match is in its
          test.
        </p>
      </PageIntro>

      {upcoming.length > 0 ? (
        <section aria-labelledby="upcoming-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
          <h2 id="upcoming-h" className="text-title font-semibold">
            Coming up
          </h2>
          {upcoming.map((m) => (
            <div key={m.id} className="flex flex-col gap-1">
              <p className="text-muted">
                {m.shift}, <LocalTime iso={m.start} />
              </p>
              <ul>
                <MatchRow match={m} />
              </ul>
              <p>
                <Link href={`/predict/${m.id}`}>Win chance and draft on the Predict page</Link>
              </p>
            </div>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="results-h" className="section-x-sm flex flex-col gap-5 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="results-h" className="text-title font-semibold">
            Results this season
          </h2>
          {season.length > 0 ? <p className="text-muted">{countMatches(season)}, newest Shift first. The winner is in bold.</p> : null}
        </div>
        {season.length > 0 ? <Shifts shifts={season} /> : <p className="text-muted">No finished matches this season.</p>}
        {earlier.length > 0 ? (
          <details>
            <summary>{countMatches(earlier)} before this season</summary>
            <div className="flex flex-col gap-5 pt-3">
              <Shifts shifts={earlier} />
            </div>
          </details>
        ) : null}
      </section>
    </>
  );
}

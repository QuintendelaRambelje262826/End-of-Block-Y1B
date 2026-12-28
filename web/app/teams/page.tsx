import type { Metadata } from "next";
import Link from "next/link";
import { HeroIcon, TeamCode } from "@/components/marks";
import { PageIntro } from "@/components/PageIntro";
import { FormChips } from "@/components/predict/TeamPanels";
import { dataset } from "@/lib/data";
import { getHeroes, type Hero } from "@/lib/deadlock-api";
import { plural, ratePercent, wonLost } from "@/lib/format";
import { divisionTables, withHeroes, type DivisionTable } from "@/lib/queries";

export const metadata: Metadata = { title: "Teams" };
export const revalidate = 3600;

function TeamRow({ team, heroesById }: { team: DivisionTable["teams"][number]; heroesById: Map<number, Hero> }) {
  const { stats } = team;
  const share = ratePercent(stats.maps.won, stats.maps.won + stats.maps.lost);
  const mostPicked = withHeroes(stats.draft?.picks ?? [], heroesById).slice(0, 3);
  return (
    <tr>
      <td className="text-left text-muted">{stats.ratingRank}</td>
      <th scope="row" className="text-left">
        <Link href={`/teams/${team.id}`} className="inline-flex min-h-11 items-center gap-2.5 font-semibold no-underline">
          <TeamCode code={team.code} size={32} />
          <span className="underline">{team.name}</span>
        </Link>
      </th>
      <td className="text-right font-semibold">{stats.rating}</td>
      <td className="text-right">{wonLost(stats.matches)}</td>
      <td className="text-right">
        {share ? (
          <>
            {share} <span className="text-muted">({wonLost(stats.maps)})</span>
          </>
        ) : (
          wonLost(stats.maps)
        )}
      </td>
      <td className="text-left">
        <FormChips form={stats.form} />
      </td>
      <td className="text-left">
        {mostPicked.length > 0 ? (
          <span className="flex gap-1.5">
            {mostPicked.map(({ hero }) => (
              <HeroIcon key={hero.id} hero={hero} size={28} alt={hero.name} />
            ))}
          </span>
        ) : (
          <span className="text-muted">No drafts</span>
        )}
      </td>
    </tr>
  );
}

function Division({ table, heroesById }: { table: DivisionTable; heroesById: Map<number, Hero> }) {
  const { division, teams, inactive } = table;
  return (
    <section aria-labelledby={`division-${division}`} className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id={`division-${division}`} className="text-title font-semibold">
          {division} division
        </h2>
        <p className="text-muted">{plural(teams.length, "team")} this season</p>
      </div>
      {teams.length > 0 ? (
        // Scrolls sideways on phones, so it takes keyboard focus (WCAG 2.1.1).
        <div className="thin-scroll overflow-x-auto" role="region" aria-label={`${division} division table`} tabIndex={0}>
          <table className="data-table min-w-[760px] table-fixed">
            <thead>
              <tr>
                <th scope="col" className="w-[6%] text-left">Rank</th>
                <th scope="col" className="w-[25%] text-left">Team</th>
                <th scope="col" className="w-[11%] text-right">DLNS rating</th>
                <th scope="col" className="w-[13%] text-right">Matches won-lost</th>
                <th scope="col" className="w-[14%] text-right">Maps won</th>
                <th scope="col" className="w-[16%] text-left">Last 5, newest right</th>
                <th scope="col" className="w-[15%] text-left">Most picked</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((team) => (
                <TeamRow key={team.id} team={team} heroesById={heroesById} />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {inactive.length > 0 ? (
        <details>
          <summary>{plural(inactive.length, "team")} without a map this season</summary>
          <ul className="flex flex-wrap gap-x-6">
            {inactive.map((team) => (
              <li key={team.id}>
                <Link href={`/teams/${team.id}`} className="inline-flex min-h-11 items-center">
                  {team.name}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

export default async function TeamsPage() {
  const heroesById = new Map((await getHeroes()).map((h) => [h.id, h]));
  return (
    <>
      <PageIntro title="Teams">
        <p>DLNS teams by division, highest DLNS rating first. Each team opens its own page: how it drafts, its season and its players.</p>
        <p className="text-meta text-muted">
          DLNS rating: an Elo-style score from this season&apos;s DLNS maps only. 1500 is average. Each division plays its own Shifts, so a rating only compares teams
          of the same division.
        </p>
      </PageIntro>
      {divisionTables(dataset).map((table) => (
        <Division key={table.division} table={table} heroesById={heroesById} />
      ))}
    </>
  );
}

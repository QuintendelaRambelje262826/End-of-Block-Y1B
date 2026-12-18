import type { Metadata } from "next";
import Link from "next/link";
import { HeroIcon, TeamCode } from "@/components/marks";
import { PageIntro } from "@/components/PageIntro";
import { FormChips } from "@/components/predict/TeamPanels";
import { dataset } from "@/lib/data";
import { getHeroes } from "@/lib/deadlock-api";
import { plural, wonLost } from "@/lib/format";
import { divisionTables, hasMaps } from "@/lib/queries";

export const metadata: Metadata = { title: "Teams" };
export const revalidate = 3600;

/** A rate needs at least this many maps before it is shown as a percentage (build brief, section 9). */
const MIN_MAPS = 5;

export default async function TeamsPage() {
  const heroes = await getHeroes();
  const heroesById = new Map(heroes.map((h) => [h.id, h]));
  const tables = divisionTables(dataset);
  return (
    <>
      <PageIntro title="Teams">
        <p>DLNS teams by division, highest DLNS rating first. Each team opens its own page: how it drafts, its season and its players.</p>
        <p className="text-meta text-muted">
          DLNS rating: an Elo-style score from DLNS maps only. 1500 is average. Teams from different divisions never meet, so ratings only compare teams within a division.
        </p>
      </PageIntro>
      {tables.map(({ division, teams }) => (
        <section key={division} aria-labelledby={`division-${division}`} className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id={`division-${division}`} className="text-title font-semibold">
              {division} division
            </h2>
            <p className="text-muted">{plural(teams.length, "team")}</p>
          </div>
          {/* Scrolls sideways on phones, so it takes keyboard focus (WCAG 2.1.1). */}
          <div className="thin-scroll overflow-x-auto" role="region" aria-label={`${division} division table`} tabIndex={0}>
            <table className="data-table min-w-[760px] table-fixed">
              <thead>
                <tr>
                  <th scope="col" className="w-[6%] text-left">
                    Rank
                  </th>
                  <th scope="col" className="w-[25%] text-left">
                    Team
                  </th>
                  <th scope="col" className="w-[11%] text-right">
                    DLNS rating
                  </th>
                  <th scope="col" className="w-[13%] text-right">
                    Matches won-lost
                  </th>
                  <th scope="col" className="w-[14%] text-right">
                    Maps won
                  </th>
                  <th scope="col" className="w-[16%] text-left">
                    Last 5, newest right
                  </th>
                  <th scope="col" className="w-[15%] text-left">
                    Most picked
                  </th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => {
                  // A team without a decided map has no rating or record worth showing yet.
                  const stats = hasMaps(team.stats) ? team.stats : null;
                  const maps = stats ? stats.maps.won + stats.maps.lost : 0;
                  // Heroes the hero list lacks are left out before taking three, so three still show.
                  const top = (stats?.draft?.picks ?? stats?.comfortHeroes ?? [])
                    .flatMap((p) => {
                      const hero = heroesById.get(p.heroId);
                      return hero ? [hero] : [];
                    })
                    .slice(0, 3);
                  return (
                    <tr key={team.id}>
                      <td className="text-left tabular-nums text-muted">{team.divisionRank ?? <span className="sr-only">Not ranked yet</span>}</td>
                      <th scope="row" className="text-left">
                        <Link href={`/teams/${team.id}`} className="inline-flex min-h-11 items-center gap-2.5 font-semibold no-underline">
                          <TeamCode code={team.code} size={32} />
                          <span className="underline">{team.name}</span>
                        </Link>
                      </th>
                      <td className="text-right font-semibold">{stats ? stats.rating : <span className="font-normal text-muted">{dataset.seasonStart ? "No maps this season" : "No matches yet"}</span>}</td>
                      <td className="text-right">{stats ? wonLost(stats.matches) : ""}</td>
                      <td className="text-right">
                        {stats && maps >= MIN_MAPS ? (
                          <>
                            {Math.round((stats.maps.won / maps) * 100)}% <span className="text-muted">({wonLost(stats.maps)})</span>
                          </>
                        ) : stats ? (
                          wonLost(stats.maps)
                        ) : (
                          ""
                        )}
                      </td>
                      <td className="text-left">{stats ? <FormChips form={stats.form} /> : null}</td>
                      <td className="text-left">
                        {top.length > 0 ? (
                          <span className="flex gap-1.5">
                            {top.map((hero) => (
                              <HeroIcon key={hero.id} hero={hero} size={28} alt={hero.name} />
                            ))}
                          </span>
                        ) : (
                          <span className="text-muted">No drafts yet</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  );
}

import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import { dataset } from "@/lib/data";
import { wonLost } from "@/lib/format";

export const metadata: Metadata = { title: "Teams" };

export default function TeamsPage() {
  const rows = dataset.teams
    .map((team) => ({ team, stats: dataset.teamStats[team.id] }))
    .sort((a, b) => (b.stats?.rating ?? 0) - (a.stats?.rating ?? 0));
  return (
    <>
      <PageIntro title="Teams">
        <p>DLNS teams by rating, DLNS maps only. Compare any two of them on the Predict page.</p>
      </PageIntro>
      <section aria-labelledby="teams-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
        <h2 id="teams-h" className="text-title font-semibold">
          All teams
        </h2>
        {/* Scrolls sideways on phones, so it takes keyboard focus (WCAG 2.1.1). */}
        <div className="thin-scroll overflow-x-auto" role="region" aria-label="Teams table" tabIndex={0}>
          <table className="data-table min-w-[520px]">
            <thead>
              <tr>
                <th scope="col" className="text-left">Team</th>
                <th scope="col" className="text-left">Division</th>
                <th scope="col" className="text-right">DLNS rating</th>
                <th scope="col" className="text-right">Matches won-lost</th>
                <th scope="col" className="text-right">Maps won-lost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ team, stats }) => (
                <tr key={team.id}>
                  <th scope="row" className="text-left font-semibold">
                    {team.name} <span className="font-normal text-muted">{team.code}</span>
                  </th>
                  <td>{team.division}</td>
                  <td className="text-right">{stats ? `${stats.rating} (#${stats.ratingRank})` : "No data"}</td>
                  <td className="text-right">{stats ? wonLost(stats.matches) : ""}</td>
                  <td className="text-right">{stats ? wonLost(stats.maps) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-meta text-muted">DLNS rating: an Elo-style score from DLNS maps only. 1500 is average.</p>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { HeroIcon } from "@/components/marks";
import { PageIntro } from "@/components/PageIntro";
import { dataset } from "@/lib/data";
import { getHeroes, getRankedHeroStats } from "@/lib/deadlock-api";
import { capitalise, formatCount } from "@/lib/format";
import { toPercent } from "@/lib/probability";

export const metadata: Metadata = { title: "Heroes" };
export const revalidate = 3600;

/** A rate needs at least this many maps before it is shown as a percentage (build brief, section 9). */
const MIN_MAPS = 5;

export default async function HeroesPage() {
  const [heroes, ranked] = await Promise.all([getHeroes(), getRankedHeroStats()]);
  return (
    <>
      <PageIntro title="Heroes">
        <p>Every playable hero, with two separate scopes: DLNS picks, and ranked games from the Deadlock API. They answer different questions, so they are never mixed.</p>
      </PageIntro>
      <section aria-labelledby="heroes-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
        <h2 id="heroes-h" className="text-title font-semibold">
          All heroes
        </h2>
        {/* Scrolls sideways on phones, so it takes keyboard focus (WCAG 2.1.1). */}
        <div className="thin-scroll overflow-x-auto" role="region" aria-label="Heroes table" tabIndex={0}>
          <table className="data-table min-w-[560px]">
            <thead>
              <tr>
                <th scope="col" className="text-left">Hero</th>
                <th scope="col" className="text-left">Role</th>
                <th scope="col" className="text-right">DLNS maps picked, won</th>
                <th scope="col" className="text-right">Ranked, Phantom and up, last 30 days</th>
              </tr>
            </thead>
            <tbody>
              {heroes.map((h) => {
                const d = dataset.heroStats[String(h.id)];
                const r = ranked?.[String(h.id)];
                return (
                  <tr key={h.id}>
                    <th scope="row" className="text-left font-semibold">
                      <span className="flex items-center gap-2.5">
                        <HeroIcon hero={h} size={32} />
                        {h.name}
                      </span>
                    </th>
                    <td>{capitalise(h.role)}</td>
                    <td className="text-right">
                      {d ? `${d.maps}, ${d.won}${d.maps >= MIN_MAPS ? ` (${Math.round((d.won / d.maps) * 100)}%)` : ""}` : <span className="text-muted">None</span>}
                    </td>
                    <td className="text-right">
                      {r && r.matches > 0 ? (
                        `won ${toPercent(r.wins / r.matches)}% of ${formatCount(r.matches)}`
                      ) : (
                        <span className="text-muted">{ranked ? "No games" : "Not available"}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-meta text-muted">Ranked numbers: Deadlock API (deadlock-api.com, not endorsed by Valve), games where both teams averaged Phantom 1 or higher.</p>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { HeroTable, type HeroRow } from "@/components/HeroTable";
import { PageIntro } from "@/components/PageIntro";
import { dataset } from "@/lib/data";
import { getHeroes, getRankedHeroStats } from "@/lib/deadlock-api";

export const metadata: Metadata = { title: "Heroes" };
export const revalidate = 3600;

export default async function HeroesPage() {
  const [heroes, ranked] = await Promise.all([getHeroes(), getRankedHeroStats()]);
  const draftedMaps = dataset.draftedMaps ?? 0;
  const rows: HeroRow[] = heroes.map((hero) => {
    const d = dataset.heroStats[String(hero.id)];
    const r = ranked?.[String(hero.id)];
    return { hero, picks: d?.maps ?? 0, won: d?.won ?? 0, bans: d?.bans ?? 0, ranked: r ?? null };
  });
  return (
    <>
      <PageIntro title="Heroes">
        <p>
          Every playable hero, in two separate scopes that are never mixed: DLNS drafts, and ranked games from the Deadlock API. Choose a column heading to sort by it.
        </p>
      </PageIntro>
      <section aria-labelledby="heroes-h" className="section-x-sm flex flex-col gap-4 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="heroes-h" className="text-title font-semibold">
            All heroes
          </h2>
          <p className="text-muted">
            DLNS: picks, wins and bans over {draftedMaps} {draftedMaps === 1 ? "map" : "maps"} with a recorded draft.
          </p>
        </div>
        <HeroTable rows={rows} draftedMaps={draftedMaps} rankedAvailable={ranked !== null} />
        <p className="text-meta text-muted">
          A percentage needs at least 5 maps behind it. Ranked: Deadlock API (deadlock-api.com, not endorsed by Valve), games in the last 30 days where both teams averaged Phantom 1
          or higher.
        </p>
      </section>
    </>
  );
}

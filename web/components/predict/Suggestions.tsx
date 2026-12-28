import { HeroCard, TeamSwatch } from "@/components/marks";
import type { Hero } from "@/lib/deadlock-api";
import { percentPair } from "@/lib/probability";
import type { Suggestion, Team } from "@/lib/schemas";

type Props = {
  suggestions: Suggestion[];
  team1: Team;
  team2: Team;
  heroesById: Map<number, Hero>;
  mapNumber: number;
  /** Each team's own map chance, as shown. */
  teamPercent: readonly [number, number];
};

/** The strongest free heroes for every team whose next step is a pick, with the chance after picking them. */
export function Suggestions({ suggestions, team1, team2, heroesById, mapNumber, teamPercent }: Props) {
  if (suggestions.length === 0) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-x-12 gap-y-6">
      {suggestions
        .toSorted((a, b) => a.forTeam - b.forTeam)
        .map(({ forTeam, when, items }) => {
          const team = forTeam === 1 ? team1 : team2;
          const now = teamPercent[forTeam - 1];
          return (
            <div key={forTeam} className="flex flex-col gap-2.5">
              <h3 className="flex items-center gap-2 text-body font-semibold">
                <TeamSwatch side={forTeam} />
                {when === "now" ? `Suggested picks for ${team.name} now` : `Best answers for ${team.name} next`}
              </h3>
              <p className="text-meta text-muted">
                Their map {mapNumber} chance after the pick, from {now}% now.
              </p>
              <ol className="flex flex-col gap-2">
                {items.map(({ heroId, pTeamMap }) => {
                  const hero = heroesById.get(heroId);
                  if (!hero) return null;
                  // The difference between the two numbers on the page, so they always agree.
                  const after = percentPair(pTeamMap)[0];
                  const points = after - now;
                  return (
                    <li key={heroId} className="flex items-center gap-3 rounded bg-raised py-1.5 pr-3 pl-1.5">
                      <span className="block w-10 flex-none">
                        <HeroCard hero={hero} sizes="40px" className="rounded" />
                      </span>
                      <span className="font-semibold">{hero.name}</span>
                      <span className="ml-auto font-semibold tabular-nums">{after}%</span>
                      <span className="rounded bg-line px-2.5 py-0.5 font-bold tabular-nums">
                        <span className="sr-only">change </span>
                        {points > 0 ? `+${points}` : points}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
    </div>
  );
}

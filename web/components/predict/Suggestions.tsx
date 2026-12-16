import { HeroCard, TeamSwatch } from "@/components/marks";
import type { Hero } from "@/lib/deadlock-api";
import { currentStep, type DraftStep } from "@/lib/draft";
import { toPercent } from "@/lib/probability";
import type { Suggestion, Team } from "@/lib/schemas";

function signed(n: number) {
  const r = Math.round(n);
  return r > 0 ? `+${r}` : `${r}`;
}

/**
 * Suggested picks for both teams (build brief, 6.6). Shown only when the model sends them; heroes that are
 * already picked or banned are left out.
 */
export function Suggestions(props: {
  suggestions: Suggestion[];
  steps: DraftStep[];
  team1: Team;
  team2: Team;
  heroesById: Map<number, Hero>;
  mapNumber: number;
  /** Each team's own map chance, as shown. */
  teamPercent: [number, number];
}) {
  const used = new Set(props.steps.flatMap((s) => (s.heroId ? [s.heroId] : [])));
  const current = currentStep(props.steps);
  const blocks = [...props.suggestions]
    .sort((a, b) => a.forTeam - b.forTeam)
    .map((s) => ({ ...s, items: s.items.filter((i) => !used.has(i.heroId) && props.heroesById.has(i.heroId)) }))
    .filter((s) => s.items.length > 0);
  if (blocks.length === 0) return null;

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-x-12 gap-y-6">
      {blocks.map((s) => {
        const team = s.forTeam === 1 ? props.team1 : props.team2;
        const nextOwn = props.steps.find((st) => st.heroId === undefined && st.team === s.forTeam && (s.when === "now" ? st.step === current?.step : st.step !== current?.step));
        const action = (s.when === "now" ? current?.action : nextOwn?.action) ?? "pick";
        const noun = action === "ban" ? "bans" : "picks";
        const heading = s.when === "now" ? `Suggested ${noun} for ${team.name} now` : `Best answers for ${team.name} next`;
        const note =
          s.when === "now"
            ? `Their map ${props.mapNumber} chance after the ${action}, up from ${props.teamPercent[s.forTeam - 1]}%.`
            : `Points each ${action} adds to their map ${props.mapNumber} chance.`;
        return (
          <div key={`${s.forTeam}-${s.when}`} className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-2 text-body font-semibold">
              <TeamSwatch side={s.forTeam} />
              {heading}
            </h3>
            <p className="text-meta text-muted">{note}</p>
            <ol className="flex flex-col gap-2">
              {s.items.map((item) => {
                const hero = props.heroesById.get(item.heroId)!;
                return (
                  <li key={item.heroId} className="flex items-center gap-3 rounded bg-raised py-1.5 pr-3 pl-1.5">
                    <span className="block w-10 flex-none">
                      <HeroCard hero={hero} sizes="40px" className="rounded" />
                    </span>
                    <span className="font-semibold">{hero.name}</span>
                    {item.pTeamMap !== undefined ? <span className="ml-auto font-semibold tabular-nums">{toPercent(item.pTeamMap)}%</span> : null}
                    <span className={`${item.pTeamMap === undefined ? "ml-auto" : ""} rounded bg-line px-2.5 py-0.5 font-bold tabular-nums`}>
                      <span className="sr-only">change </span>
                      {signed(item.delta)}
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

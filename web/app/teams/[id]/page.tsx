import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChanceSummary } from "@/components/ChanceSummary";
import { LocalTime } from "@/components/LocalTime";
import { HeroCard, HeroIcon, TeamCode } from "@/components/marks";
import { SampleNotice } from "@/components/PageIntro";
import { FormChips, RosterList } from "@/components/predict/TeamPanels";
import { dataset } from "@/lib/data";
import { getHeroes, getRanks, type Hero } from "@/lib/deadlock-api";
import { mapsWon, ordinal, plural, rankName, ratePercent, wonLost } from "@/lib/format";
import { predictMatch } from "@/lib/model";
import { divisionTables, getTeam, hasMaps, nextMatchOf, teamResults, withHeroes, type TeamDetail, type TeamResult } from "@/lib/queries";
import type { Team, TeamStats } from "@/lib/schemas";
import type { MatchLite } from "@/lib/teams";

export const revalidate = 3600;
export const dynamicParams = false;

const teamsById = new Map(dataset.teams.map((t) => [t.id, t]));

export function generateStaticParams() {
  return dataset.teams.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/teams/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: teamsById.get(id)?.name ?? "Team" };
}

function Records({ team, stats }: { team: TeamDetail; stats: TeamStats }) {
  const ranked = divisionTables(dataset).find((d) => d.division === team.division)?.teams.length;
  const share = ratePercent(stats.maps.won, stats.maps.won + stats.maps.lost);
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))] gap-x-6 gap-y-4">
      <div className="flex flex-col gap-0.5">
        <dt className="text-meta text-muted">DLNS rating</dt>
        <dd className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-title font-semibold tabular-nums">{stats.rating}</span>
          <span className="text-muted">
            {ordinal(stats.ratingRank)} of {ranked} in {team.division}
          </span>
        </dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="text-meta text-muted">Matches won-lost</dt>
        <dd className="text-title font-semibold tabular-nums">{wonLost(stats.matches)}</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="text-meta text-muted">Maps won</dt>
        <dd className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-title font-semibold tabular-nums">{share ?? wonLost(stats.maps)}</span>
          {share ? <span className="text-muted tabular-nums">{wonLost(stats.maps)}</span> : null}
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-meta text-muted">Last 5, newest right</dt>
        <dd>
          <FormChips form={stats.form} />
        </dd>
      </div>
    </dl>
  );
}

/** Five heroes with "banned in 10 of 48 maps", as struck icons like the bans on the draft board. */
function BanList({ label, note, items, maps, heroesById }: { label: string; note: string; items: { heroId: number; maps: number }[]; maps: number; heroesById: Map<number, Hero> }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-body font-semibold">{label}</h3>
      <p className="text-meta text-muted">{note}</p>
      {items.length === 0 ? <p className="text-muted">No bans recorded yet.</p> : null}
      <ol aria-label={label} className="flex flex-col">
        {withHeroes(items, heroesById)
          .slice(0, 5)
          .map(({ hero, maps: banned }) => {
            const rate = ratePercent(banned, maps);
            return (
              <li key={hero.id} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
                <HeroIcon hero={hero} size={40} banned />
                <span className="font-semibold">{hero.name}</span>
                <span className="ml-auto text-right text-meta text-muted tabular-nums">
                  banned in {banned} of {plural(maps, "map")}
                  {rate ? ` (${rate})` : ""}
                </span>
              </li>
            );
          })}
      </ol>
    </div>
  );
}

function Draft({ team, draft, heroesById }: { team: Team; draft: TeamStats["draft"]; heroesById: Map<number, Hero> }) {
  return (
    <section aria-labelledby="draft-h" className="section-x flex flex-col gap-7 rounded bg-surface py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="draft-h" className="text-title font-semibold">
          How they draft
        </h2>
        {draft && draft.maps > 0 ? <p className="text-muted">From their {plural(draft.maps, "DLNS map")} this season with a recorded draft.</p> : null}
      </div>
      {draft && draft.maps > 0 ? (
        <>
          <div className="flex flex-col gap-3">
            <h3 className="text-body font-semibold">Most picked</h3>
            <ol aria-label="Most picked heroes" className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6">
              {withHeroes(draft.picks, heroesById)
                .slice(0, 6)
                .map(({ hero, maps, won }) => (
                  <li key={hero.id} className="flex min-w-0 flex-col gap-1.5">
                    <HeroCard hero={hero} sizes="(min-width: 1280px) 190px, (min-width: 640px) 15vw, 30vw" className="rounded" />
                    <span className="font-semibold">{hero.name}</span>
                    <span className="text-meta text-muted tabular-nums">{mapsWon(maps, won)}</span>
                  </li>
                ))}
            </ol>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(340px,100%),1fr))] gap-x-12 gap-y-7">
            <BanList label="Bans most" note="The heroes they take away from opponents." items={draft.bans} maps={draft.maps} heroesById={heroesById} />
            <BanList label="Banned against them" note="The heroes opponents take away from them." items={draft.bannedAgainst} maps={draft.maps} heroesById={heroesById} />
          </div>
        </>
      ) : (
        <p className="text-muted">No drafts of {team.name} are recorded this season.</p>
      )}
    </section>
  );
}

/** Matches as one ordered line, each a link to its match page. On narrow screens the line wraps like text. */
function ResultLine({ results, label }: { results: TeamResult[]; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-wrap gap-y-2">
      {results.map((r, i) => {
        const opponent = teamsById.get(r.opponentId);
        const won = r.mapsFor > r.mapsAgainst;
        return (
          <li key={r.id} className="relative w-[60px] flex-none">
            {/* The line through the chips, joining each match to the next. */}
            <span
              aria-hidden="true"
              className={`absolute top-[21px] h-0.5 bg-field-border ${i === 0 ? "left-1/2" : "left-0"} ${i === results.length - 1 ? "right-1/2" : "right-0"}`}
            />
            <Link href={`/matches/${r.id}`} className="relative flex flex-col items-center gap-1 rounded px-1 pt-2.5 pb-2 text-meta no-underline hover:bg-raised">
              <span className="sr-only">
                {r.shift}, {r.round}: {won ? "won" : "lost"} {r.mapsFor}-{r.mapsAgainst} against {opponent?.name}
              </span>
              <span aria-hidden="true" className={`form-chip inline-flex items-center justify-center rounded font-bold ${won ? "bg-ink text-ground" : "bg-line text-ink"}`}>
                {won ? "W" : "L"}
              </span>
              <span aria-hidden="true" className="font-semibold text-ink">
                {opponent?.code}
              </span>
              <span aria-hidden="true" className="text-ink tabular-nums">
                {r.mapsFor}-{r.mapsAgainst}
              </span>
              <span aria-hidden="true" className="text-muted tabular-nums">
                {/* "Shift #69" is #69; the few events without a number keep the first word. */}
                {r.shift.match(/#\d+/)?.[0] ?? r.shift.split(" ").at(-1)}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function Results({ id }: { id: string }) {
  const { season, earlier } = teamResults(dataset, id);
  return (
    <section aria-labelledby="season-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="season-h" className="text-title font-semibold">
          Season
        </h2>
        {season.length > 0 ? <p className="text-muted">{plural(season.length, "match", "matches")}, oldest first. Each one opens its match page.</p> : null}
      </div>
      {season.length > 0 ? <ResultLine results={season} label="Matches this season, oldest first" /> : <p className="text-muted">No matches this season.</p>}
      {earlier.length > 0 ? (
        <details>
          <summary>{plural(earlier.length, "match", "matches")} before this season</summary>
          <ResultLine results={earlier} label="Matches before this season, oldest first" />
        </details>
      ) : null}
    </section>
  );
}

async function NextMatch({ match }: { match: MatchLite }) {
  const team1 = teamsById.get(match.team1Id)!;
  const team2 = teamsById.get(match.team2Id)!;
  return (
    <section aria-labelledby="next-h" className="section-x-sm flex flex-col gap-4 rounded bg-surface py-6">
      <div className="flex flex-col gap-1">
        <h2 id="next-h" className="text-title font-semibold">
          Next match
        </h2>
        <p className="text-muted">
          <Link href={`/matches/${match.id}`}>
            {team1.name} vs {team2.name}
          </Link>
          , {match.shift}, {match.round}. <LocalTime iso={match.start} />.
        </p>
      </div>
      <ChanceSummary match={match} team1={team1} team2={team2} prediction={await predictMatch(match)} />
    </section>
  );
}

export default async function TeamPage({ params }: PageProps<"/teams/[id]">) {
  const { id } = await params;
  const team = getTeam(dataset, id);
  if (!team) notFound();
  const next = nextMatchOf(dataset, id);
  const [heroes, ranks] = await Promise.all([getHeroes(), getRanks()]);
  const opponent = next && teamsById.get(next.team1Id === id ? next.team2Id : next.team1Id);

  return (
    <>
      <section aria-labelledby="page-h" className="section-x-sm flex flex-col gap-5 rounded bg-surface py-6">
        <div className="flex flex-wrap items-center gap-3">
          <TeamCode code={team.code} />
          <h1 id="page-h" className="text-number font-bold leading-tight">
            {team.name}
          </h1>
          <span className="text-muted">{team.division} division</span>
        </div>
        {hasMaps(team.stats) ? <Records team={team} stats={team.stats} /> : <p className="text-muted">No DLNS maps this season.</p>}
        {next && opponent ? (
          <p>
            Next match: <Link href={`/matches/${next.id}`}>{`against ${opponent.name}, ${next.round}`}</Link>, <LocalTime iso={next.start} />.
          </p>
        ) : null}
        <SampleNotice />
      </section>

      <Draft team={team} draft={team.stats?.draft} heroesById={new Map(heroes.map((h) => [h.id, h]))} />
      <Results id={id} />
      {next ? <NextMatch match={next} /> : null}

      <section aria-labelledby="players-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="players-h" className="text-title font-semibold">
            Players
          </h2>
          {team.averageRank ? <p className="text-muted">Average rank {rankName(team.averageRank, ranks)}.</p> : null}
        </div>
        <p className="text-meta text-muted">The last known line-up, without players who have moved to another team.</p>
        <RosterList players={team.roster} ranks={ranks} />
      </section>
    </>
  );
}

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
import { DEFAULT_ORDERS, formatOf, parsePickBanOrder } from "@/lib/draft";
import { ordinal, plural, rankName, ratePercent, wonLost } from "@/lib/format";
import { predict } from "@/lib/model";
import { divisionTables, getTeam, hasMaps, nextMatchOf, teamSeason, type SeasonStop } from "@/lib/queries";
import type { Team } from "@/lib/schemas";

export const revalidate = 3600;
export const dynamicParams = false;

/** A rate needs at least this many maps before it is shown as a percentage (build brief, section 9). */
const MIN_MAPS = 5;

export function generateStaticParams() {
  return dataset.teams.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/teams/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: dataset.teams.find((t) => t.id === id)?.name ?? "Team" };
}

const percent = (part: number, whole: number) => {
  const rate = ratePercent(part, whole, MIN_MAPS);
  return rate ? ` (${rate})` : "";
};

/** "Banned in 10 of 48 maps": one row of the ban lists, a struck icon like the draft board's bans. */
function BanList({ items, maps, heroesById, label }: { items: { heroId: number; maps: number }[]; maps: number; heroesById: Map<number, Hero>; label: string }) {
  const shown = items.flatMap((b) => {
    const hero = heroesById.get(b.heroId);
    return hero ? [{ ...b, hero }] : [];
  });
  if (shown.length === 0) return <p className="text-muted">No bans recorded yet.</p>;
  return (
    <ol aria-label={label} className="flex flex-col">
      {shown.slice(0, 5).map(({ hero, maps: banned }) => (
        <li key={hero.id} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
          <HeroIcon hero={hero} size={40} banned />
          <span className="font-semibold">{hero.name}</span>
          <span className="ml-auto text-right text-meta text-muted tabular-nums">
            banned in {banned} of {plural(maps, "map")}
            {percent(banned, maps)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The season as one ordered line, one stop per finished match, each a link to its match page. On narrow screens
 * the line wraps like text, so every match stays in view.
 */
function SeasonLine({ stops, teamsById }: { stops: SeasonStop[]; teamsById: Map<string, Team> }) {
  return (
    <div>
      <ol aria-label="Season, one stop per match, oldest first" className="flex flex-wrap gap-y-2">
        {stops.map((s, i) => {
          const opponent = teamsById.get(s.opponentId);
          return (
            <li key={s.id} className="relative w-[60px] flex-none">
              {/* The line through the result chips, joining each stop to the next. */}
              <span
                aria-hidden="true"
                className={`absolute top-[21px] h-0.5 bg-field-border ${i === 0 ? "left-1/2" : "left-0"} ${i === stops.length - 1 ? "right-1/2" : "right-0"}`}
              />
              <Link href={`/matches/${s.id}`} className="relative flex flex-col items-center gap-1 rounded px-1 pt-2.5 pb-2 text-meta no-underline hover:bg-raised">
                <span className="sr-only">
                  {s.shift}, {s.round}: {s.won ? "won" : "lost"} {s.mapsFor}-{s.mapsAgainst} against {opponent?.name ?? s.opponentId}
                </span>
                <span
                  aria-hidden="true"
                  className={`form-chip inline-flex items-center justify-center rounded font-bold ${s.won ? "bg-ink text-ground" : "bg-line text-ink"}`}
                >
                  {s.won ? "W" : "L"}
                </span>
                <span aria-hidden="true" className="font-semibold text-ink">
                  {opponent?.code ?? "?"}
                </span>
                <span aria-hidden="true" className="text-ink tabular-nums">
                  {s.mapsFor}-{s.mapsAgainst}
                </span>
                <span aria-hidden="true" className="text-muted tabular-nums">
                  #{s.shift.replace(/\D/g, "")}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default async function TeamPage({ params }: PageProps<"/teams/[id]">) {
  const { id } = await params;
  const team = getTeam(dataset, id);
  if (!team) notFound();

  const next = nextMatchOf(dataset, id);
  const steps = next?.currentMap?.steps ?? parsePickBanOrder(DEFAULT_ORDERS["3-ban"]);
  const [heroes, ranks, outcome] = await Promise.all([
    getHeroes(),
    getRanks(),
    next
      ? predict(
          { matchId: next.id, team1Id: next.team1Id, team2Id: next.team2Id, bestOf: next.bestOf, mapNumber: next.currentMap?.mapNumber ?? 1, draft: { format: formatOf(steps), steps } },
          { revalidate: 300 },
        )
      : null,
  ]);
  const heroesById = new Map(heroes.map((h) => [h.id, h]));
  const teamsById = new Map(dataset.teams.map((t) => [t.id, t]));
  // A team without a decided map has no rating or record worth showing yet.
  const stats = hasMaps(team.stats) ? team.stats : null;
  const draft = team.stats?.draft;
  const division = divisionTables(dataset).find((d) => d.division === team.division);
  const divisionRank = division?.teams.find((t) => t.id === id)?.divisionRank;
  const season = teamSeason(dataset, id);
  const mapsPlayed = stats ? stats.maps.won + stats.maps.lost : 0;
  // Without a decided map this season: say so for the season when older matches exist (import-data --since).
  const playedBefore = dataset.matches.some((m) => m.team1Id === id || m.team2Id === id);
  const emptyText = playedBefore ? "No decided DLNS maps this season yet." : "No DLNS matches in the data yet.";
  const picks = (draft?.picks ?? []).flatMap((p) => {
    const hero = heroesById.get(p.heroId);
    return hero ? [{ ...p, hero }] : [];
  });
  const nextTeam1 = next ? teamsById.get(next.team1Id) : undefined;
  const nextTeam2 = next ? teamsById.get(next.team2Id) : undefined;
  const nextOpponent = next ? teamsById.get(next.team1Id === id ? next.team2Id : next.team1Id) : undefined;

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
        {stats ? (
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))] gap-x-6 gap-y-4">
            <div className="flex flex-col gap-0.5">
              <dt className="text-meta text-muted">DLNS rating</dt>
              <dd className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-title font-semibold tabular-nums">{stats.rating}</span>
                {divisionRank && division ? (
                  <span className="text-muted">
                    {ordinal(divisionRank)} of {division.ranked} in {team.division}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-meta text-muted">Matches won-lost</dt>
              <dd className="text-title font-semibold tabular-nums">{wonLost(stats.matches)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-meta text-muted">Maps won</dt>
              <dd className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-title font-semibold tabular-nums">
                  {ratePercent(stats.maps.won, mapsPlayed, MIN_MAPS) ?? wonLost(stats.maps)}
                </span>
                {mapsPlayed >= MIN_MAPS ? <span className="text-muted tabular-nums">{wonLost(stats.maps)}</span> : null}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-meta text-muted">Last 5, newest right</dt>
              <dd>
                <FormChips form={stats.form} />
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-muted">{emptyText}</p>
        )}
        {next && nextOpponent ? (
          <p>
            Next match: <Link href={`/matches/${next.id}`}>{`against ${nextOpponent.name}, ${next.round}`}</Link>, <LocalTime iso={next.start} />.
          </p>
        ) : null}
        <SampleNotice />
      </section>

      <section aria-labelledby="draft-h" className="section-x flex flex-col gap-7 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="draft-h" className="text-title font-semibold">
            How they draft
          </h2>
          <p className="text-muted">{draft && draft.maps > 0 ? `From their ${plural(draft.maps, "DLNS map")} with a recorded draft.` : ""}</p>
        </div>
        {draft && draft.maps > 0 ? (
          <>
            <div className="flex flex-col gap-3">
              <h3 className="text-body font-semibold">Most picked</h3>
              <ol aria-label="Most picked heroes" className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6">
                {picks.slice(0, 6).map(({ hero, maps, won }) => (
                  <li key={hero.id} className="flex min-w-0 flex-col gap-1.5">
                    <HeroCard hero={hero} sizes="(min-width: 1280px) 190px, (min-width: 640px) 15vw, 30vw" className="rounded" />
                    <span className="font-semibold">{hero.name}</span>
                    <span className="text-meta text-muted tabular-nums">
                      {plural(maps, "map")}, won {won}
                      {percent(won, maps)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(340px,100%),1fr))] gap-x-12 gap-y-7">
              <div className="flex flex-col gap-2">
                <h3 className="text-body font-semibold">Bans most</h3>
                <p className="text-meta text-muted">The heroes they take away from opponents.</p>
                <BanList items={draft.bans} maps={draft.maps} heroesById={heroesById} label="Heroes they ban most" />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="text-body font-semibold">Banned against them</h3>
                <p className="text-meta text-muted">The heroes opponents take away from them.</p>
                <BanList items={draft.bannedAgainst} maps={draft.maps} heroesById={heroesById} label="Heroes banned against them most" />
              </div>
            </div>
          </>
        ) : (
          <p className="text-muted">No recorded drafts for {team.name} yet.</p>
        )}
      </section>

      <section aria-labelledby="season-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="season-h" className="text-title font-semibold">
            Season
          </h2>
          <p className="text-muted">{season.length > 0 ? `${plural(season.length, "match", "matches")}, oldest first. Each one opens its match page.` : ""}</p>
        </div>
        {season.length > 0 ? <SeasonLine stops={season} teamsById={teamsById} /> : <p className="text-muted">No finished matches yet.</p>}
        <p className="text-meta text-muted">DLNS rating: an Elo-style score from DLNS maps only. 1500 is average. Teams from different divisions never meet, so ratings only compare teams within a division.</p>
      </section>

      {next && nextTeam1 && nextTeam2 && outcome ? (
        <section aria-labelledby="next-h" className="section-x-sm flex flex-col gap-4 rounded bg-surface py-6">
          <div className="flex flex-col gap-1">
            <h2 id="next-h" className="text-title font-semibold">
              Next match
            </h2>
            <p className="text-muted">
              <Link href={`/matches/${next.id}`}>
                {nextTeam1.name} vs {nextTeam2.name}
              </Link>
              , {next.shift}, {next.round}. <LocalTime iso={next.start} />.
            </p>
          </div>
          <ChanceSummary match={next} team1={nextTeam1} team2={nextTeam2} outcome={outcome} />
        </section>
      ) : null}

      <section aria-labelledby="players-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="players-h" className="text-title font-semibold">
            Players
          </h2>
          {team.averageRank ? <p className="text-muted">Average rank {rankName(team.averageRank, ranks)}.</p> : null}
        </div>
        <RosterList players={team.roster} ranks={ranks} />
      </section>
    </>
  );
}

import Image from "next/image";
import Link from "next/link";
import { LocalDay } from "@/components/LocalTime";
import { HeroIcon, TeamSwatch } from "@/components/marks";
import type { Hero, RankInfo } from "@/lib/deadlock-api";
import { mapsWon, plural, rankName, ratePercent, wonLost } from "@/lib/format";
import type { Player, Team, TeamStats } from "@/lib/schemas";
import { hasMaps } from "@/lib/queries";
import { averageRank, formLabel, type HeadToHead } from "@/lib/teams";

/** The last five results as W and L chips, newest right, with the words for screen readers. */
export function FormChips({ form }: { form: readonly ("W" | "L")[] }) {
  if (form.length === 0) return <span className="text-muted">No matches this season</span>;
  return (
    <span role="img" aria-label={formLabel(form)} className="inline-flex gap-[3px]">
      {form.map((f, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`form-chip inline-flex items-center justify-center rounded text-meta font-bold ${f === "W" ? "bg-ink text-ground" : "bg-line text-ink"}`}
        >
          {f}
        </span>
      ))}
    </span>
  );
}

/** "63% (24-14)", or only "2-1" with too few maps for a percentage. In a right-hand column the percentage comes last. */
export function MapRecord({ maps, mirrored = false }: { maps: TeamStats["maps"]; mirrored?: boolean }) {
  const share = ratePercent(maps.won, maps.won + maps.lost);
  if (!share) return wonLost(maps);
  const record = <span className="text-muted">({wonLost(maps)})</span>;
  return mirrored ? (
    <>
      {record} {share}
    </>
  ) : (
    <>
      {share} {record}
    </>
  );
}

function headToHeadSentence(h: HeadToHead, team1: Team, team2: Team, beforeMatch: boolean) {
  const [a, b] = h.matches;
  const [x, y] = h.maps;
  if (a + b === 0) return beforeMatch ? "They had not met in DLNS before this match." : "They have not met in DLNS yet.";
  const lead = beforeMatch ? "led" : "lead";
  if (a > b) return `${team1.name} ${lead} ${a}-${b} in matches, ${x}-${y} in maps.`;
  if (b > a) return `${team2.name} ${lead} ${b}-${a} in matches, ${y}-${x} in maps.`;
  return `${beforeMatch ? "They were level" : "Level"} at ${a}-${b} in matches, ${x}-${y} in maps.`;
}

const LATEST_MEETINGS = 5;

/** Earlier matches between two teams, newest first, each a link to its match page. */
function Meetings({ meetings, team1, team2 }: { meetings: HeadToHead["meetings"]; team1: Team; team2: Team }) {
  return (
    <ul className="flex flex-col gap-1.5 text-meta">
      {meetings.map((m) => (
        <li key={m.id} className="flex justify-between gap-3">
          <Link href={`/matches/${m.id}`} className="text-muted">
            <LocalDay iso={m.start} />, {m.shift}
          </Link>
          <span className="text-right">
            {(m.winnerId === team1.id ? team1 : team2).name} won {m.winnerMaps}-{m.loserMaps}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * One plain table: team 1 value, the stat, team 2 value (build brief, 6.8), then the head to head. On the page of
 * a finished match, `beforeMatch` says that the stats are today's and the head to head counts earlier meetings.
 */
export function TeamComparison(props: {
  team1: Team;
  team2: Team;
  stats1?: TeamStats;
  stats2?: TeamStats;
  players: Player[];
  ranks: RankInfo[];
  h2h: HeadToHead;
  beforeMatch?: boolean;
}) {
  const { team1, team2, stats1, stats2 } = props;
  const avg1 = averageRank(props.players.filter((p) => p.teamId === team1.id));
  const avg2 = averageRank(props.players.filter((p) => p.teamId === team2.id));
  const statRow = "text-center text-meta font-medium text-muted";
  const none = <span className="text-muted">No data</span>;
  return (
    <section aria-labelledby="cmp-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="cmp-h" className="text-title font-semibold">
          Team comparison
        </h2>
        <p className="text-muted">DLNS results of this season.{props.beforeMatch ? " Both teams as they are now, not at the time of this match." : ""}</p>
      </div>
      {/* Scrolls sideways on the narrowest screens (320px), so it takes keyboard focus (WCAG 2.1.1). */}
      <div className="thin-scroll overflow-x-auto" role="region" aria-label="Team comparison table" tabIndex={0}>
        <table className="data-table min-w-[300px]">
          <caption className="sr-only">
            {team1.name} and {team2.name} compared on their DLNS results of this season
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-[34%] text-left font-semibold text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <TeamSwatch side={1} />
                  {team1.code}
                </span>
              </th>
              <th scope="col" className="w-[32%] text-center">
                Stat
              </th>
              <th scope="col" className="w-[34%] text-right font-semibold text-ink">
                <span className="inline-flex items-center gap-1.5">
                  {team2.code}
                  <TeamSwatch side={2} />
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="text-left font-semibold">
                {hasMaps(stats1) ? (
                  <>
                    {stats1.rating} <span className="font-normal text-muted">#{stats1.ratingRank}</span>
                  </>
                ) : (
                  none
                )}
              </td>
              <th scope="row" className={statRow}>
                DLNS rating, rank in division
              </th>
              <td className="text-right font-semibold">
                {hasMaps(stats2) ? (
                  <>
                    <span className="font-normal text-muted">#{stats2.ratingRank}</span> {stats2.rating}
                  </>
                ) : (
                  none
                )}
              </td>
            </tr>
            <tr>
              <td className="text-left">{stats1 ? wonLost(stats1.matches) : none}</td>
              <th scope="row" className={statRow}>
                Matches won-lost
              </th>
              <td className="text-right">{stats2 ? wonLost(stats2.matches) : none}</td>
            </tr>
            <tr>
              <td className="text-left">{stats1 ? <MapRecord maps={stats1.maps} /> : none}</td>
              <th scope="row" className={statRow}>
                Maps won
              </th>
              <td className="text-right">{stats2 ? <MapRecord maps={stats2.maps} mirrored /> : none}</td>
            </tr>
            <tr>
              <td className="text-left">{stats1 ? <FormChips form={stats1.form} /> : none}</td>
              <th scope="row" className={statRow}>
                Last 5, newest right
              </th>
              <td className="text-right">{stats2 ? <FormChips form={stats2.form} /> : none}</td>
            </tr>
            <tr>
              <td className="text-left">{avg1 ? rankName(avg1, props.ranks) : none}</td>
              <th scope="row" className={statRow}>
                Average player rank
              </th>
              <td className="text-right">{avg2 ? rankName(avg2, props.ranks) : none}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-meta text-muted">DLNS rating: an Elo-style score from this season&apos;s DLNS maps only. 1500 is average.</p>
      <h3 className="mt-2 text-body font-semibold">{props.beforeMatch ? "Head to head before this match" : "Head to head"}, all seasons</h3>
      <p>{headToHeadSentence(props.h2h, team1, team2, props.beforeMatch ?? false)}</p>
      <Meetings meetings={props.h2h.meetings.slice(0, LATEST_MEETINGS)} team1={team1} team2={team2} />
      {props.h2h.meetings.length > LATEST_MEETINGS ? (
        <details>
          <summary>{plural(props.h2h.meetings.length - LATEST_MEETINGS, "earlier meeting")}</summary>
          <Meetings meetings={props.h2h.meetings.slice(LATEST_MEETINGS)} team1={team1} team2={team2} />
        </details>
      ) : null}
    </section>
  );
}

/** Each team's most picked heroes this season, DLNS only, always with the number of maps (build brief, 6.9). */
export function ComfortHeroes(props: { teams: [Team, Team]; stats: [TeamStats | undefined, TeamStats | undefined]; heroesById: Map<number, Hero> }) {
  return (
    <section aria-labelledby="comfort-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
      <h2 id="comfort-h" className="text-title font-semibold">
        Comfort heroes
      </h2>
      <p className="text-meta text-muted">Most picked this season, DLNS only.</p>
      {props.teams.map((team, i) => {
        const list = [...(props.stats[i]?.comfortHeroes ?? [])].sort((a, b) => b.maps - a.maps).slice(0, 3);
        return (
          <div key={team.id} className="flex flex-col gap-2">
            <h3 className={`${i === 0 ? "mt-1" : "mt-2"} flex items-center gap-1.5 text-body font-semibold`}>
              <TeamSwatch side={i === 0 ? 1 : 2} />
              {team.name}
            </h3>
            {list.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {list.map((c) => {
                  const hero = props.heroesById.get(c.heroId);
                  if (!hero) return null;
                  return (
                    <li key={c.heroId} className="flex items-center gap-2.5">
                      <HeroIcon hero={hero} size={32} />
                      <span className="font-semibold">{hero.name}</span>
                      <span className="ml-auto text-meta text-muted tabular-nums">
                        {mapsWon(c.maps, c.won)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted">No DLNS maps this season.</p>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** One team's players with their rank badge and the rank written out. */
export function RosterList({ players, ranks }: { players: Player[]; ranks: RankInfo[] }) {
  if (players.length === 0) return <p className="text-muted">No current players known.</p>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-1.5">
      {players.map((p) => {
        const badge = p.rank ? ranks.find((r) => r.tier === p.rank!.tier)?.badge : null;
        return (
          <li key={p.name} className="flex items-center gap-2">
            {badge ? <Image src={badge} alt="" width={30} height={24} className="h-6 w-[30px] object-contain" /> : <span className="h-6 w-[30px]" />}
            <span className="flex flex-col leading-tight">
              <span className="font-semibold">{p.name}</span>
              <span className="text-meta text-muted">{p.rank ? rankName(p.rank, ranks) : "Rank unknown"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Players with their rank badge and the rank written out (build brief, 6.10). */
export function Rosters(props: { teams: [Team, Team]; players: Player[]; ranks: RankInfo[] }) {
  return (
    <section aria-labelledby="roster-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
      <h2 id="roster-h" className="text-title font-semibold">
        Rosters
      </h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-x-12 gap-y-4">
        {props.teams.map((team, i) => {
          const roster = props.players.filter((p) => p.teamId === team.id);
          return (
            <div key={team.id} className="flex flex-col gap-2">
              <h3 className="flex items-center gap-1.5 text-body font-semibold">
                <TeamSwatch side={i === 0 ? 1 : 2} />
                {team.name}
              </h3>
              <RosterList players={roster} ranks={props.ranks} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

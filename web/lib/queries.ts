/** What the pages and the read-only API routes ask of the dataset. Pure functions, unit tested. */
import type { Hero } from "./deadlock-api";
import type { Dataset, Match, ModelExport, Player, Rank, Team, TeamStats } from "./schemas";
import { averageRank, headToHead, isFinished, lite, liteWithCurrentMap, upcomingMatch, type HeadToHead, type MatchLite } from "./teams";

export type TeamSummary = Team & { stats: TeamStats | null };
export type TeamDetail = TeamSummary & { roster: Player[]; averageRank: Rank | null; recentMatches: MatchLite[] };
export type MatchStatus = "upcoming" | "finished";
export type MatchDetail = { match: Match; headToHead: HeadToHead };

/** Adds the hero to every entry. Heroes that the Deadlock API doesn't list are left out. */
export function withHeroes<T extends { heroId: number }>(entries: readonly T[], heroesById: ReadonlyMap<number, Hero>): (T & { hero: Hero })[] {
  return entries.flatMap((entry) => {
    const hero = heroesById.get(entry.heroId);
    return hero ? [{ ...entry, hero }] : [];
  });
}

/** True when a team has at least one decided DLNS map: only then do its rating and rank mean anything. */
export function hasMaps(stats: TeamStats | null | undefined): stats is TeamStats {
  return Boolean(stats && stats.maps.won + stats.maps.lost > 0);
}

/** All teams, highest DLNS rating first; teams without a decided map last, by name. */
export function listTeams(data: Dataset): TeamSummary[] {
  const rating = (s: TeamStats | null) => (hasMaps(s) ? s.rating : -Infinity);
  return data.teams.map((t) => ({ ...t, stats: data.teamStats[t.id] ?? null })).sort((a, b) => rating(b.stats) - rating(a.stats) || a.name.localeCompare(b.name));
}

/** One team with its roster and its last ten finished matches, newest first. Undefined for an unknown id. */
export function getTeam(data: Dataset, id: string): TeamDetail | undefined {
  const team = data.teams.find((t) => t.id === id);
  if (!team) return undefined;
  const roster = data.players.filter((p) => p.teamId === id);
  const recentMatches = data.matches
    .filter((m) => (m.team1Id === id || m.team2Id === id) && isFinished(m))
    .sort((a, b) => b.start.localeCompare(a.start))
    .slice(0, 10)
    .map(lite);
  return { ...team, stats: data.teamStats[id] ?? null, roster, averageRank: averageRank(roster) ?? null, recentMatches };
}

export function isMatchStatus(value: string | null): value is MatchStatus {
  return value === "upcoming" || value === "finished";
}

/** Matches without drafts. Upcoming ones soonest first; otherwise newest first. */
export function listMatches(data: Dataset, status?: MatchStatus): MatchLite[] {
  const matches = data.matches.filter((m) => (status === "upcoming" ? !isFinished(m) : status === "finished" ? isFinished(m) : true));
  const sorted = [...matches].sort((a, b) => (status === "upcoming" ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start)));
  return sorted.map(lite);
}

/**
 * One match with its drafts and the two teams' head to head before it: only meetings that started earlier, so a
 * past match never lists later meetings, or itself. Undefined for an unknown id.
 */
export function getMatch(data: Dataset, id: string): MatchDetail | undefined {
  const match = data.matches.find((m) => m.id === id);
  if (!match) return undefined;
  const before = data.matches.filter((m) => m.start < match.start).map(lite);
  return { match, headToHead: headToHead(before, match.team1Id, match.team2Id) };
}

/** The teams of one division that played a decided map this season, best first, and the ones that did not. */
export type DivisionTable = { division: string; teams: (TeamSummary & { stats: TeamStats })[]; inactive: Team[] };

/** Teams by division. Each division plays its own Shifts, so a rating only compares teams of the same division. */
export function divisionTables(data: Dataset): DivisionTable[] {
  const teams = listTeams(data);
  return [...new Set(data.teams.map((t) => t.division))].map((division) => {
    const members = teams.filter((t) => t.division === division);
    return {
      division,
      teams: members.flatMap((t) => (hasMaps(t.stats) ? [{ ...t, stats: t.stats }] : [])),
      inactive: members.filter((t) => !hasMaps(t.stats)),
    };
  });
}

/** The two teams for a what-if when no match is planned: the best team and the next one of its division. */
export function bestPair(data: Dataset): [string, string] {
  const [best, second] = listTeams(data);
  const division = divisionTables(data).find((d) => d.division === best.division);
  return [best.id, (division?.teams[1] ?? second).id];
}

/** One finished match of a team, seen from that team. */
export type TeamResult = { id: string; shift: string; round: string; opponentId: string; mapsFor: number; mapsAgainst: number };

function resultFor(teamId: string, m: Match): TeamResult {
  const [maps1, maps2] = m.score ?? [0, 0];
  const isTeam1 = m.team1Id === teamId;
  return {
    id: m.id,
    shift: m.shift,
    round: m.round,
    opponentId: isTeam1 ? m.team2Id : m.team1Id,
    mapsFor: isTeam1 ? maps1 : maps2,
    mapsAgainst: isTeam1 ? maps2 : maps1,
  };
}

/** Splits matches at the season start, so every page counts the same season as the stats do. */
function bySeason<T extends Pick<Match, "start">>(data: Dataset, matches: T[]): { season: T[]; earlier: T[] } {
  const start = data.seasonStart ?? "";
  return { season: matches.filter((m) => m.start >= start), earlier: matches.filter((m) => m.start < start) };
}

/** A team's finished matches, oldest first: this season, and before it. */
export function teamResults(data: Dataset, id: string): { season: TeamResult[]; earlier: TeamResult[] } {
  const played = data.matches.filter((m) => (m.team1Id === id || m.team2Id === id) && isFinished(m)).sort((a, b) => a.start.localeCompare(b.start));
  const { season, earlier } = bySeason(data, played);
  return { season: season.map((m) => resultFor(id, m)), earlier: earlier.map((m) => resultFor(id, m)) };
}

/** The matches of one Shift. The divisions play a Shift with the same number on different days. */
export type ShiftResults = { shift: string; matches: MatchLite[] };

function byShift(matches: MatchLite[]): ShiftResults[] {
  return [...Map.groupBy(matches, (m) => m.shift)].map(([shift, played]) => ({ shift, matches: played }));
}

/** Finished matches by Shift, newest first: this season, and before it. */
export function resultsByShift(data: Dataset): { season: ShiftResults[]; earlier: ShiftResults[] } {
  const { season, earlier } = bySeason(data, listMatches(data, "finished"));
  return { season: byShift(season), earlier: byShift(earlier) };
}

/** A team's next unfinished match, with the map being drafted, or undefined. */
export function nextMatchOf(data: Dataset, id: string): MatchLite | undefined {
  const next = upcomingMatch(data.matches.filter((m) => m.team1Id === id || m.team2Id === id));
  return next && liteWithCurrentMap(next);
}

/** The model's chance for team 1 of a finished map, before the draft and after the `covered` steps it saw. */
export type MapChance = { before: number; after: number; covered: number };

/**
 * The model's chance for one map of a match, only when that map is in the test set: a map the model was not
 * trained on. Chances for maps it learned from would flatter it, so those stay hidden. Oriented to the match's
 * team 1 whichever way round the export lists the teams.
 */
export function testSetChance(exp: ModelExport, match: Pick<Match, "id" | "team1Id" | "team2Id">, mapNumber: number): MapChance | undefined {
  const entry = exp.maps.find((m) => m.matchId === match.id && m.mapNumber === mapNumber && m.inTestSet);
  if (!entry) return undefined;
  const flipped = entry.team1Id === match.team2Id && entry.team2Id === match.team1Id;
  if (!flipped && !(entry.team1Id === match.team1Id && entry.team2Id === match.team2Id)) return undefined;
  const before = entry.curve[0];
  const after = entry.curve[entry.curve.length - 1];
  const covered = entry.heroIds.length;
  return flipped ? { before: 1 - before, after: 1 - after, covered } : { before, after, covered };
}

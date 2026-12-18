/**
 * The answers of the read-only API routes (build brief, section 5): teams, one team, matches, one match.
 * Pure functions over the dataset, so the routes stay thin and these stay tested.
 */
import type { Dataset, Match, ModelExport, Player, Rank, Team, TeamStats } from "./schemas";
import { averageRank, currentMapOf, headToHead, isFinished, upcomingMatch, type HeadToHead, type MatchLite } from "./teams";

export type TeamSummary = Team & { stats: TeamStats | null };
export type TeamDetail = TeamSummary & { roster: Player[]; averageRank: Rank | null; recentMatches: MatchLite[] };
export type MatchStatus = "upcoming" | "finished";
export type MatchDetail = { match: Match; headToHead: HeadToHead };

/** A match without its drafts, as in lib/teams.ts. */
export function lite(m: Match): MatchLite {
  return { id: m.id, start: m.start, division: m.division, shift: m.shift, round: m.round, bestOf: m.bestOf, team1Id: m.team1Id, team2Id: m.team2Id, score: m.score, slmnUrl: m.slmnUrl };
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

/** `divisionRank` is null for a team without a decided map; `ranked` counts the teams that have one. */
export type DivisionTable = { division: string; ranked: number; teams: (TeamSummary & { divisionRank: number | null })[] };

/**
 * Teams by division, highest rating first, with the rank within their division (equal ratings share a rank, as
 * in lib/derive.ts). Divisions never play each other, so a rating only compares teams of the same division.
 */
export function divisionTables(data: Dataset): DivisionTable[] {
  const divisions = [...new Set(data.teams.map((t) => t.division))];
  return divisions.map((division) => {
    const teams = listTeams(data)
      .filter((t) => t.division === division)
      .map((t) => ({ ...t, divisionRank: hasMaps(t.stats) ? t.stats.ratingRank : null }));
    return { division, ranked: teams.filter((t) => t.divisionRank !== null).length, teams };
  });
}

/** One finished match of a team, seen from that team. */
export type SeasonStop = { id: string; start: string; shift: string; round: string; opponentId: string; won: boolean; mapsFor: number; mapsAgainst: number };

/** A team's finished matches since the season start, oldest first: its season as one line. */
export function teamSeason(data: Dataset, id: string): SeasonStop[] {
  return data.matches
    .filter((m) => (m.team1Id === id || m.team2Id === id) && isFinished(m) && m.score && (!data.seasonStart || m.start >= data.seasonStart))
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((m) => {
      const isTeam1 = m.team1Id === id;
      const mapsFor = isTeam1 ? m.score![0] : m.score![1];
      const mapsAgainst = isTeam1 ? m.score![1] : m.score![0];
      return { id: m.id, start: m.start, shift: m.shift, round: m.round, opponentId: isTeam1 ? m.team2Id : m.team1Id, won: mapsFor > mapsAgainst, mapsFor, mapsAgainst };
    });
}

/** A team's next unfinished match, with the map being drafted, or undefined. */
export function nextMatchOf(data: Dataset, id: string): MatchLite | undefined {
  const next = upcomingMatch(data.matches.filter((m) => m.team1Id === id || m.team2Id === id));
  if (!next) return undefined;
  const current = currentMapOf(next);
  return current ? { ...lite(next), currentMap: current } : lite(next);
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
  if (!entry || entry.curve.length === 0) return undefined;
  const flipped = entry.team1Id === match.team2Id && entry.team2Id === match.team1Id;
  if (!flipped && !(entry.team1Id === match.team1Id && entry.team2Id === match.team2Id)) return undefined;
  const before = entry.curve[0];
  const after = entry.curve[entry.curve.length - 1];
  const covered = entry.heroIds.length;
  return flipped ? { before: 1 - before, after: 1 - after, covered } : { before, after, covered };
}

/**
 * The answers of the read-only API routes (build brief, section 5): teams, one team, matches, one match.
 * Pure functions over the dataset, so the routes stay thin and these stay tested.
 */
import type { Dataset, Match, Player, Rank, Team, TeamStats } from "./schemas";
import { averageRank, headToHead, isFinished, type HeadToHead, type MatchLite } from "./teams";

export type TeamSummary = Team & { stats: TeamStats | null };
export type TeamDetail = TeamSummary & { roster: Player[]; averageRank: Rank | null; recentMatches: MatchLite[] };
export type MatchStatus = "upcoming" | "finished";
export type MatchDetail = { match: Match; headToHead: HeadToHead };

/** A match without its drafts, as in lib/teams.ts. */
export function lite(m: Match): MatchLite {
  return { id: m.id, start: m.start, division: m.division, shift: m.shift, round: m.round, bestOf: m.bestOf, team1Id: m.team1Id, team2Id: m.team2Id, score: m.score, slmnUrl: m.slmnUrl };
}

/** All teams, highest DLNS rating first; teams without stats last, by name. */
export function listTeams(data: Dataset): TeamSummary[] {
  return data.teams
    .map((t) => ({ ...t, stats: data.teamStats[t.id] ?? null }))
    .sort((a, b) => (b.stats?.rating ?? -Infinity) - (a.stats?.rating ?? -Infinity) || a.name.localeCompare(b.name));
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

/** One match with its drafts and the two teams' head to head. Undefined for an unknown id. */
export function getMatch(data: Dataset, id: string): MatchDetail | undefined {
  const match = data.matches.find((m) => m.id === id);
  if (!match) return undefined;
  return { match, headToHead: headToHead(data.matches.map(lite), match.team1Id, match.team2Id) };
}

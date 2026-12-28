/**
 * Team helpers that work on plain data, so both the server and the browser can use them. Pure, unit tested.
 */
import { emptyDraft } from "./draft";
import { capitalise } from "./format";
import { mapsToWin } from "./probability";
import type { MapResult, Match, Player, Rank } from "./schemas";

/** The compact match the Predict page receives: no drafts for finished matches. */
export type MatchLite = Omit<Match, "maps"> & {
  /** The map being played or drafted now, for unfinished matches. */
  currentMap?: Pick<MapResult, "mapNumber" | "format" | "steps">;
};

export function isFinished(m: Pick<Match, "bestOf" | "score">): boolean {
  const need = mapsToWin(m.bestOf);
  return Boolean(m.score && (m.score[0] >= need || m.score[1] >= need));
}

/**
 * The map being played or drafted in an unfinished match: the first map without a winner, or, between maps, the
 * next map with an empty draft in the format of the last one. A map without draft data starts from an empty
 * draft. Undefined for a finished match.
 */
export function currentMapOf(m: Pick<Match, "bestOf" | "score" | "maps">): MatchLite["currentMap"] {
  if (isFinished(m)) return undefined;
  const maps = [...m.maps].sort((a, b) => a.mapNumber - b.mapNumber);
  const open = maps.find((map) => map.winner === undefined);
  if (open) {
    return { mapNumber: open.mapNumber, format: open.format, steps: open.steps.length > 0 ? open.steps : emptyDraft(open.format) };
  }
  const format = maps[maps.length - 1]?.format ?? "3-ban";
  const played = Math.max(maps.length, m.score ? m.score[0] + m.score[1] : 0);
  return { mapNumber: played + 1, format, steps: emptyDraft(format) };
}

/** A match without the drafts of its maps. */
export function lite({ maps, ...match }: Match): MatchLite {
  return match;
}

/** The same, with the map being played or drafted now. */
export function liteWithCurrentMap(m: Match): MatchLite {
  const currentMap = currentMapOf(m);
  return currentMap ? { ...lite(m), currentMap } : lite(m);
}

/** The next match to show: the earliest one that is not finished. */
export function upcomingMatch<T extends Pick<Match, "start" | "bestOf" | "score">>(matches: readonly T[]): T | undefined {
  return [...matches].filter((m) => !isFinished(m)).sort((a, b) => a.start.localeCompare(b.start))[0];
}

/** The unfinished match between two teams, in either order, and whether it lists them the other way round. */
export function findOpenMatch<T extends Pick<Match, "start" | "bestOf" | "score" | "team1Id" | "team2Id">>(
  matches: readonly T[],
  teamA: string,
  teamB: string,
): { match: T; flipped: boolean } | undefined {
  const open = [...matches].filter((m) => !isFinished(m)).sort((a, b) => a.start.localeCompare(b.start));
  for (const match of open) {
    if (match.team1Id === teamA && match.team2Id === teamB) return { match, flipped: false };
    if (match.team1Id === teamB && match.team2Id === teamA) return { match, flipped: true };
  }
  return undefined;
}

/**
 * The open match the Predict page shows for a pair of teams (team 1 and team 2 as the model sees them). The page's
 * own match wins while the pair is still its two teams in its order; otherwise the earliest open match.
 */
export function resolveOpenMatch<T extends Pick<Match, "id" | "start" | "bestOf" | "score" | "team1Id" | "team2Id">>(
  matches: readonly T[],
  pair: { a: string; b: string },
  pinnedId: string | undefined,
): { match: T; flipped: boolean } | undefined {
  const pinned = pinnedId ? matches.find((m) => m.id === pinnedId && !isFinished(m)) : undefined;
  if (pinned && pinned.team1Id === pair.a && pinned.team2Id === pair.b) return { match: pinned, flipped: false };
  return findOpenMatch(matches, pair.a, pair.b);
}

export type Meeting = { id: string; start: string; shift: string; winnerId: string; winnerMaps: number; loserMaps: number };

export type HeadToHead = {
  /** Matches and maps won, in the order the two teams were given. */
  matches: [number, number];
  maps: [number, number];
  /** Newest first. */
  meetings: Meeting[];
};

/** Finished matches between two teams. */
export function headToHead(matches: readonly MatchLite[], teamA: string, teamB: string): HeadToHead {
  const result: HeadToHead = { matches: [0, 0], maps: [0, 0], meetings: [] };
  for (const m of matches) {
    const pair = (m.team1Id === teamA && m.team2Id === teamB) || (m.team1Id === teamB && m.team2Id === teamA);
    if (!pair || !m.score || !isFinished(m)) continue;
    const aIsTeam1 = m.team1Id === teamA;
    const aMaps = aIsTeam1 ? m.score[0] : m.score[1];
    const bMaps = aIsTeam1 ? m.score[1] : m.score[0];
    result.maps[0] += aMaps;
    result.maps[1] += bMaps;
    const aWon = aMaps > bMaps;
    result.matches[aWon ? 0 : 1] += 1;
    result.meetings.push({
      id: m.id,
      start: m.start,
      shift: m.shift,
      winnerId: aWon ? teamA : teamB,
      winnerMaps: Math.max(aMaps, bMaps),
      loserMaps: Math.min(aMaps, bMaps),
    });
  }
  result.meetings.sort((x, y) => y.start.localeCompare(x.start));
  return result;
}

/**
 * Average of the players' ranks, on a scale of 6 subranks per tier. A simplification: ranks are ordered labels,
 * not measurements, so the result is a rough summary, rounded to the nearest subrank.
 */
export function averageRank(players: readonly Pick<Player, "rank">[]): Rank | undefined {
  const values = players.flatMap((p) => (p.rank ? [p.rank.tier * 6 + (p.rank.subrank - 1)] : []));
  if (values.length === 0) return undefined;
  const mean = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  return { tier: Math.floor(mean / 6), subrank: (mean % 6) + 1 };
}

/** "Win, win, loss, win, win" for screen readers. */
export function formLabel(form: readonly ("W" | "L")[]): string {
  return capitalise(form.map((f) => (f === "W" ? "win" : "loss")).join(", "));
}

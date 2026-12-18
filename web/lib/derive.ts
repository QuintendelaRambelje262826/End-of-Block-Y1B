/**
 * Stats the site works out from the DLNS match history itself (build brief, section 5: "computed from
 * data/dlns.json"). scripts/import-data.ts runs these once per build and stores the results in data/dlns.json
 * as `teamStats` and `heroStats`. Pure functions, unit tested.
 */
import type { Match, Team, TeamStats } from "./schemas";
import { isFinished } from "./teams";

/** The DLNS rating: Elo over maps, everyone starting at 1500 (Elo 1978; the usual chess constants). */
export const RATING_START = 1500;
export const RATING_K = 32;
/** Comfort heroes shown per team. */
const COMFORT_COUNT = 3;

export type MapOutcome = { matchId: string; start: string; order: number; team1Id: string; team2Id: string; winner: 1 | 2 };

export type DeriveOptions = {
  /** Only count matches that start on or after this ISO date, for example the start of the season. */
  since?: string;
};

function inScope(m: Pick<Match, "start">, options: DeriveOptions) {
  return !options.since || m.start >= options.since;
}

/**
 * Every decided map, oldest first. Map winners are used when the data has them. Maps the score counts but the
 * data leaves out (older records with only a series score, or a partial map list) are filled in from the score;
 * their order inside the match is unknown, so they alternate, starting with the team that won more of them.
 * When the map winners and the score disagree, the map winners count.
 */
export function decidedMaps(matches: readonly Match[], options: DeriveOptions = {}): MapOutcome[] {
  const out: MapOutcome[] = [];
  for (const m of matches) {
    if (!inScope(m, options)) continue;
    const winners: (1 | 2)[] = m.maps
      .filter((map) => map.winner !== undefined)
      .sort((a, b) => a.mapNumber - b.mapNumber)
      .map((map) => map.winner!);
    let left1 = m.score ? m.score[0] - winners.filter((w) => w === 1).length : 0;
    let left2 = m.score ? m.score[1] - winners.filter((w) => w === 2).length : 0;
    if (left1 < 0 || left2 < 0) left1 = left2 = 0;
    let next: 1 | 2 = left1 >= left2 ? 1 : 2;
    while (left1 + left2 > 0) {
      if ((next === 1 && left1 === 0) || (next === 2 && left2 === 0)) next = next === 1 ? 2 : 1;
      winners.push(next);
      if (next === 1) left1 -= 1;
      else left2 -= 1;
      next = next === 1 ? 2 : 1;
    }
    winners.forEach((winner, i) => out.push({ matchId: m.id, start: m.start, order: i, team1Id: m.team1Id, team2Id: m.team2Id, winner }));
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.matchId.localeCompare(b.matchId) || a.order - b.order);
}

/** Elo ratings after all decided maps. Teams without a map keep 1500. */
export function ratings(teams: readonly Pick<Team, "id">[], maps: readonly MapOutcome[]): Map<string, number> {
  const r = new Map(teams.map((t) => [t.id, RATING_START]));
  for (const map of maps) {
    const a = r.get(map.team1Id) ?? RATING_START;
    const b = r.get(map.team2Id) ?? RATING_START;
    const expectedA = 1 / (1 + 10 ** ((b - a) / 400));
    const change = RATING_K * ((map.winner === 1 ? 1 : 0) - expectedA);
    r.set(map.team1Id, a + change);
    r.set(map.team2Id, b - change);
  }
  return r;
}

/** Rank 1 is the highest rating; equal rounded ratings share a rank (1, 2, 2, 4). */
export function ratingRanks(rounded: Map<string, number>): Map<string, number> {
  const sorted = [...rounded.entries()].sort((x, y) => y[1] - x[1]);
  const ranks = new Map<string, number>();
  sorted.forEach(([id, value], i) => {
    const prev = sorted[i - 1];
    ranks.set(id, prev && prev[1] === value ? ranks.get(prev[0])! : i + 1);
  });
  return ranks;
}

type HeroCount = { maps: number; won: number };
type HeroStat = { maps: number; won: number; bans: number };

/** Decided maps with a recorded draft: the denominator for pick and ban rates. */
export function draftedMapCount(matches: readonly Match[], options: DeriveOptions = {}): number {
  let n = 0;
  for (const m of matches) {
    if (!inScope(m, options)) continue;
    n += m.maps.filter((map) => map.winner !== undefined && map.steps.some((s) => s.heroId !== undefined)).length;
  }
  return n;
}

/** Maps picked, won and banned per hero, over decided maps with a recorded draft. */
export function deriveHeroStats(matches: readonly Match[], options: DeriveOptions = {}): Record<string, HeroStat> {
  const stats: Record<string, HeroStat> = {};
  for (const m of matches) {
    if (!inScope(m, options)) continue;
    for (const map of m.maps) {
      if (map.winner === undefined) continue;
      for (const s of map.steps) {
        if (s.heroId === undefined) continue;
        const entry = (stats[String(s.heroId)] ??= { maps: 0, won: 0, bans: 0 });
        if (s.action === "ban") {
          entry.bans += 1;
        } else {
          entry.maps += 1;
          if (s.team === map.winner) entry.won += 1;
        }
      }
    }
  }
  return stats;
}

function byMaps<T extends { heroId: number; maps: number; won?: number }>(list: T[]): T[] {
  return list.sort((x, y) => y.maps - x.maps || (y.won ?? 0) - (x.won ?? 0) || x.heroId - y.heroId);
}

/**
 * Records, last five, DLNS rating and rank, and comfort heroes for every team. The rank is within the team's
 * division, because divisions never play each other; teams without a decided map share the rank after the rest.
 */
export function deriveTeamStats(
  teams: readonly (Pick<Team, "id"> & { division?: string })[],
  matches: readonly Match[],
  options: DeriveOptions = {},
): Record<string, TeamStats> {
  const maps = decidedMaps(matches, options);
  const rounded = new Map([...ratings(teams, maps).entries()].map(([id, value]) => [id, Math.round(value)]));
  const played = new Set(maps.flatMap((m) => [m.team1Id, m.team2Id]));
  const ranks = new Map<string, number>();
  for (const division of new Set(teams.map((t) => t.division))) {
    const members = teams.filter((t) => t.division === division);
    const ranked = members.filter((t) => played.has(t.id));
    for (const [id, rank] of ratingRanks(new Map(ranked.map((t) => [t.id, rounded.get(t.id) ?? RATING_START])))) ranks.set(id, rank);
    for (const t of members) if (!played.has(t.id)) ranks.set(t.id, ranked.length + 1);
  }
  const finished = matches.filter((m) => inScope(m, options) && m.score && isFinished(m)).sort((a, b) => a.start.localeCompare(b.start));

  const result: Record<string, TeamStats> = {};
  for (const team of teams) {
    const mine = finished.filter((m) => m.team1Id === team.id || m.team2Id === team.id);
    const won = (m: Match) => {
      const [s1, s2] = m.score!;
      return m.team1Id === team.id ? s1 > s2 : s2 > s1;
    };
    const mapRecord = { won: 0, lost: 0 };
    for (const map of maps) {
      if (map.team1Id !== team.id && map.team2Id !== team.id) continue;
      const side = map.team1Id === team.id ? 1 : 2;
      if (map.winner === side) mapRecord.won += 1;
      else mapRecord.lost += 1;
    }
    const heroes = new Map<number, HeroCount>();
    const bans = new Map<number, number>();
    const bannedAgainst = new Map<number, number>();
    let draftedMaps = 0;
    for (const m of matches) {
      if (!inScope(m, options) || (m.team1Id !== team.id && m.team2Id !== team.id)) continue;
      const side = m.team1Id === team.id ? 1 : 2;
      for (const map of m.maps) {
        if (map.winner === undefined || !map.steps.some((s) => s.heroId !== undefined)) continue;
        draftedMaps += 1;
        for (const s of map.steps) {
          if (s.heroId === undefined) continue;
          if (s.action === "ban") {
            const target = s.team === side ? bans : bannedAgainst;
            target.set(s.heroId, (target.get(s.heroId) ?? 0) + 1);
            continue;
          }
          if (s.team !== side) continue;
          const entry = heroes.get(s.heroId) ?? { maps: 0, won: 0 };
          entry.maps += 1;
          if (map.winner === side) entry.won += 1;
          heroes.set(s.heroId, entry);
        }
      }
    }
    const picks = byMaps([...heroes.entries()].map(([heroId, c]) => ({ heroId, maps: c.maps, won: c.won })));
    const toList = (counts: Map<number, number>) => byMaps([...counts.entries()].map(([heroId, maps]) => ({ heroId, maps })));
    result[team.id] = {
      rating: rounded.get(team.id) ?? RATING_START,
      ratingRank: ranks.get(team.id) ?? teams.length,
      matches: { won: mine.filter(won).length, lost: mine.filter((m) => !won(m)).length },
      maps: mapRecord,
      form: mine.slice(-5).map((m) => (won(m) ? "W" : "L")),
      comfortHeroes: picks.slice(0, COMFORT_COUNT),
      draft: { maps: draftedMaps, picks, bans: toList(bans), bannedAgainst: toList(bannedAgainst) },
    };
  }
  return result;
}

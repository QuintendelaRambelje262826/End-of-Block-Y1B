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
 * Every decided map, oldest first. Map winners are used when the data has them. A match with only a series
 * score (older records) counts its maps from the score; their order inside the match is unknown, so they
 * alternate, starting with the winner.
 */
export function decidedMaps(matches: readonly Match[], options: DeriveOptions = {}): MapOutcome[] {
  const out: MapOutcome[] = [];
  for (const m of matches) {
    if (!inScope(m, options)) continue;
    const withWinner = m.maps.filter((map) => map.winner !== undefined).sort((a, b) => a.mapNumber - b.mapNumber);
    if (withWinner.length > 0) {
      withWinner.forEach((map, i) => out.push({ matchId: m.id, start: m.start, order: i, team1Id: m.team1Id, team2Id: m.team2Id, winner: map.winner! }));
    } else if (m.score) {
      let [left1, left2] = m.score;
      const first: 1 | 2 = left1 >= left2 ? 1 : 2;
      let next: 1 | 2 = first;
      for (let i = 0; left1 + left2 > 0; i++) {
        if ((next === 1 && left1 === 0) || (next === 2 && left2 === 0)) next = next === 1 ? 2 : 1;
        out.push({ matchId: m.id, start: m.start, order: i, team1Id: m.team1Id, team2Id: m.team2Id, winner: next });
        if (next === 1) left1 -= 1;
        else left2 -= 1;
        next = next === 1 ? 2 : 1;
      }
    }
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

/** Maps picked and won per hero, over decided maps with a recorded draft. */
export function deriveHeroStats(matches: readonly Match[], options: DeriveOptions = {}): Record<string, HeroCount> {
  const stats: Record<string, HeroCount> = {};
  for (const m of matches) {
    if (!inScope(m, options)) continue;
    for (const map of m.maps) {
      if (map.winner === undefined) continue;
      for (const s of map.steps) {
        if (s.action !== "pick" || s.heroId === undefined) continue;
        const entry = (stats[String(s.heroId)] ??= { maps: 0, won: 0 });
        entry.maps += 1;
        if (s.team === map.winner) entry.won += 1;
      }
    }
  }
  return stats;
}

/** Records, last five, DLNS rating and rank, and comfort heroes for every team. */
export function deriveTeamStats(teams: readonly Pick<Team, "id">[], matches: readonly Match[], options: DeriveOptions = {}): Record<string, TeamStats> {
  const maps = decidedMaps(matches, options);
  const rounded = new Map([...ratings(teams, maps).entries()].map(([id, value]) => [id, Math.round(value)]));
  const ranks = ratingRanks(rounded);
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
    for (const m of matches) {
      if (!inScope(m, options) || (m.team1Id !== team.id && m.team2Id !== team.id)) continue;
      const side = m.team1Id === team.id ? 1 : 2;
      for (const map of m.maps) {
        if (map.winner === undefined) continue;
        for (const s of map.steps) {
          if (s.team !== side || s.action !== "pick" || s.heroId === undefined) continue;
          const entry = heroes.get(s.heroId) ?? { maps: 0, won: 0 };
          entry.maps += 1;
          if (map.winner === side) entry.won += 1;
          heroes.set(s.heroId, entry);
        }
      }
    }
    result[team.id] = {
      rating: rounded.get(team.id) ?? RATING_START,
      ratingRank: ranks.get(team.id) ?? teams.length,
      matches: { won: mine.filter(won).length, lost: mine.filter((m) => !won(m)).length },
      maps: mapRecord,
      form: mine.slice(-5).map((m) => (won(m) ? "W" : "L")),
      comfortHeroes: [...heroes.entries()]
        .sort((x, y) => y[1].maps - x[1].maps || y[1].won - x[1].won || x[0] - y[0])
        .slice(0, COMFORT_COUNT)
        .map(([heroId, c]) => ({ heroId, maps: c.maps, won: c.won })),
    };
  }
  return result;
}

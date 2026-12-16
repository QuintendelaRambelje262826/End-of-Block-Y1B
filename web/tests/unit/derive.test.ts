import { describe, expect, it } from "vitest";
import { RATING_START, decidedMaps, deriveHeroStats, deriveTeamStats, ratingRanks, ratings } from "@/lib/derive";
import { DEFAULT_ORDERS, parsePickBanOrder } from "@/lib/draft";
import { MatchSchema, type Match } from "@/lib/schemas";

const teams = [{ id: "a" }, { id: "b" }, { id: "c" }];

/** A full 2-ban draft where team 1 picks heroes 1-6 and team 2 picks 11-16; bans are 21-24. */
function draft(): Match["maps"][number]["steps"] {
  let pick1 = 1;
  let pick2 = 11;
  let ban = 21;
  return parsePickBanOrder(DEFAULT_ORDERS["2-ban"]).map((s) => ({
    ...s,
    heroId: s.action === "ban" ? ban++ : s.team === 1 ? pick1++ : pick2++,
  }));
}

function match(id: string, start: string, team1Id: string, team2Id: string, winners: (1 | 2)[], withDraft = true): Match {
  const score: [number, number] = [winners.filter((w) => w === 1).length, winners.filter((w) => w === 2).length];
  return MatchSchema.parse({
    id,
    start,
    division: "EU",
    shift: "Shift #1",
    round: "group stage",
    bestOf: 3,
    team1Id,
    team2Id,
    score,
    maps: winners.map((winner, i) => ({ mapNumber: i + 1, format: "2-ban", steps: withDraft ? draft() : [], winner })),
  });
}

const season: Match[] = [
  match("m1", "2026-09-04T19:00:00Z", "a", "b", [1, 1]),
  match("m2", "2026-09-11T19:00:00Z", "b", "c", [1, 2, 2]),
  match("m3", "2026-09-18T19:00:00Z", "c", "a", [2, 1, 2]),
  match("m4", "2026-09-25T19:00:00Z", "a", "b", [2, 1, 2], false),
];

describe("decidedMaps", () => {
  it("lists every decided map in time order", () => {
    const maps = decidedMaps(season);
    expect(maps).toHaveLength(2 + 3 + 3 + 3);
    expect(maps[0]).toMatchObject({ matchId: "m1", winner: 1 });
    expect(maps.map((m) => m.matchId)).toEqual(["m1", "m1", "m2", "m2", "m2", "m3", "m3", "m3", "m4", "m4", "m4"]);
  });

  it("counts maps from the score when map winners are missing, alternating from the winner", () => {
    const scoreOnly = MatchSchema.parse({ ...season[0], id: "s", score: [1, 2], maps: [] });
    expect(decidedMaps([scoreOnly]).map((m) => m.winner)).toEqual([2, 1, 2]);
  });

  it("skips matches before the season start", () => {
    expect(decidedMaps(season, { since: "2026-09-15T00:00:00Z" }).map((m) => m.matchId)).toEqual(["m3", "m3", "m3", "m4", "m4", "m4"]);
  });
});

describe("ratings", () => {
  it("moves the winner up, the loser down, and keeps the total", () => {
    const r = ratings(teams, decidedMaps([season[0]]));
    expect(r.get("a")).toBeGreaterThan(RATING_START);
    expect(r.get("b")).toBeLessThan(RATING_START);
    expect(r.get("c")).toBe(RATING_START);
    const total = [...ratings(teams, decidedMaps(season)).values()].reduce((x, y) => x + y, 0);
    expect(total).toBeCloseTo(RATING_START * teams.length, 9);
  });

  it("gives the first win between equal teams exactly K / 2", () => {
    const r = ratings(teams, decidedMaps([season[0]]).slice(0, 1));
    expect(r.get("a")).toBeCloseTo(1516, 9);
  });

  it("shares a rank between equal ratings", () => {
    expect(ratingRanks(new Map([["x", 1550], ["y", 1500], ["z", 1500], ["w", 1450]]))).toEqual(
      new Map([["x", 1], ["y", 2], ["z", 2], ["w", 4]]),
    );
  });
});

describe("deriveTeamStats", () => {
  const stats = deriveTeamStats(teams, season);

  it("counts matches and maps", () => {
    // a: won m1 (2-0) and m3 (2-1 as team 2), lost m4 (1-2).
    expect(stats.a.matches).toEqual({ won: 2, lost: 1 });
    expect(stats.a.maps).toEqual({ won: 2 + 2 + 1, lost: 0 + 1 + 2 });
    expect(stats.b.matches).toEqual({ won: 1, lost: 2 });
    expect(stats.c.matches).toEqual({ won: 1, lost: 1 });
  });

  it("lists the last five matches, oldest first", () => {
    expect(stats.a.form).toEqual(["W", "W", "L"]);
    expect(stats.b.form).toEqual(["L", "L", "W"]);
  });

  it("ranks the ratings", () => {
    const ranks = Object.values(stats).map((s) => s.ratingRank).sort();
    expect(ranks).toEqual([1, 2, 3]);
    expect(Object.values(stats).every((s) => Number.isInteger(s.rating))).toBe(true);
  });

  it("finds comfort heroes from the team's own picks in decided maps", () => {
    // a picked heroes 1-6 as team 1 (m1: 2 maps) and 11-16 as team 2 (m3: 3 maps); m4 has no draft.
    expect(stats.a.comfortHeroes).toHaveLength(3);
    expect(stats.a.comfortHeroes[0]).toEqual({ heroId: 11, maps: 3, won: 2 });
  });
});

describe("deriveHeroStats", () => {
  it("counts maps picked and won per hero", () => {
    const heroes = deriveHeroStats(season);
    // Hero 1 is always team 1's first pick: m1 (2 maps, both won), m2 (3 maps, 1 won), m3 (3 maps, 1 won).
    expect(heroes["1"]).toEqual({ maps: 8, won: 4 });
    expect(heroes["21"]).toBeUndefined();
  });
});

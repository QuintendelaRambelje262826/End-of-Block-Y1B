import { describe, expect, it } from "vitest";
import { matchesFilters } from "@/components/HeroFilters";
import { compareHeroRows, type SortKey } from "@/components/HeroTable";

const hero = (id: number, name: string) => ({ id, name, role: "mystic" as const, icon: "", card: "" });

describe("sorting the hero table", () => {
  const rows = [
    { hero: hero(1, "Alpha"), picks: 3, won: 3, bans: 0, ranked: null },
    { hero: hero(2, "Bravo"), picks: 5, won: 1, bans: 2, ranked: { wins: 40, matches: 100 } },
    { hero: hero(3, "Charlie"), picks: 10, won: 6, bans: 1, ranked: { wins: 60, matches: 100 } },
    { hero: hero(4, "Delta"), picks: 0, won: 0, bans: 4, ranked: { wins: 0, matches: 0 } },
  ];
  const order = (key: SortKey, descending: boolean) => rows.toSorted((a, b) => compareHeroRows(a, b, { key, descending })).map((r) => r.hero.name);

  it("puts heroes without a rate last whichever way a rate column runs", () => {
    expect(order("winRate", true)).toEqual(["Charlie", "Bravo", "Alpha", "Delta"]);
    expect(order("winRate", false)).toEqual(["Bravo", "Charlie", "Alpha", "Delta"]);
    expect(order("ranked", false)).toEqual(["Bravo", "Charlie", "Alpha", "Delta"]);
  });
  it("sorts counts and names both ways", () => {
    expect(order("bans", true)).toEqual(["Delta", "Bravo", "Charlie", "Alpha"]);
    expect(order("name", false)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });
});

describe("the hero filters", () => {
  it("ignore spaces and signs in the search, and combine it with the role", () => {
    expect(matchesFilters(hero(1, "Mo & Krill"), "mokr", "all")).toBe(true);
    expect(matchesFilters(hero(1, "Mo & Krill"), "Mo &", "mystic")).toBe(true);
    expect(matchesFilters(hero(1, "Mo & Krill"), "mo", "healer")).toBe(false);
  });
});

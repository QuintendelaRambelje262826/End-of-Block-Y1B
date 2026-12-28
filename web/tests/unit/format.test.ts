import { describe, expect, it } from "vitest";
import { fallbackRanks } from "@/lib/deadlock-api";
import { bandLabel, formatCount, formatDay, formatMatchTime, mapsWon, noHeroesText, ordinal, plural, rankName, ratePercent } from "@/lib/format";

describe("dates", () => {
  it("are in British English and in the time of DLNS", () => {
    expect(formatMatchTime("2026-12-18T20:00:00Z")).toBe("Fri 18 Dec 2026, 21:00 CET");
    expect(formatDay("2026-11-20T20:00:00Z")).toBe("20 Nov 2026");
  });
  it("have no time when the data only has a date, stored as midnight UTC", () => {
    expect(formatMatchTime("2026-08-17T00:00:00.000Z")).toBe("17 Aug 2026");
    expect(formatMatchTime("2026-08-17T00:00:00.000Z", "America/New_York")).toBe("17 Aug 2026");
    expect(formatDay("2026-08-17T00:00:00.000Z", "America/New_York")).toBe("17 Aug 2026");
  });
});

describe("ratePercent", () => {
  it("needs 5 maps", () => {
    expect(ratePercent(3, 4)).toBeNull();
    expect(ratePercent(3, 5)).toBe("60%");
  });
  it("only says 0% and 100% when that is exactly right", () => {
    expect(ratePercent(0, 223)).toBe("0%");
    expect(ratePercent(1, 223)).toBe("<1%");
    expect(ratePercent(222, 223)).toBe(">99%");
    expect(ratePercent(223, 223)).toBe("100%");
  });
});

describe("words around numbers", () => {
  it("name a group of win chances, also the last one", () => {
    expect(bandLabel(0.6, 0.7)).toBe("60 to 70%");
    expect(bandLabel(0.8, 1)).toBe("80% or more");
  });
  it("counts", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 112].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "112th"]);
    expect([plural(1, "map"), plural(48, "map"), plural(2, "match", "matches")]).toEqual(["1 map", "48 maps", "2 matches"]);
    expect(formatCount(24889)).toBe("24,889");
  });
  it("gives maps won with their rate, or without one when there are few maps", () => {
    expect(mapsWon(11, 7)).toBe("11 maps, won 7 (64%)");
    expect(mapsWon(1, 0)).toBe("1 map, won 0");
  });
  it("names a rank", () => {
    expect(rankName({ tier: 8, subrank: 6 }, fallbackRanks())).toBe("Oracle 6");
  });
  it("names the chosen role when no hero is left, so it never blames the search for the filter", () => {
    expect(noHeroesText("haze", "healer")).toBe('No healers match "haze".');
    expect(noHeroesText("zzz", "all")).toBe('No heroes match "zzz".');
    expect(noHeroesText("", "marksman")).toBe("No marksmen in the hero list.");
  });
});

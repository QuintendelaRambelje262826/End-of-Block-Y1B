import { describe, expect, it } from "vitest";
import {
  confidenceWord,
  frequencyPhrase,
  mapConfidenceLine,
  nearestFraction,
  percentPair,
  pointsChange,
  replayCells,
  seriesChanceWithCurrentMap,
  seriesHeadline,
  seriesWinChance,
  toPercent,
  underdogLine,
  winRaceChance,
} from "@/lib/probability";

describe("seriesWinChance (brief, section 14)", () => {
  it("returns the map chance for a best of 1", () => {
    expect(seriesWinChance(0.61, 1)).toBeCloseTo(0.61, 10);
  });
  it("gives 0.66 for a best of 3 at 0.61", () => {
    expect(seriesWinChance(0.61, 3)).toBeCloseTo(0.6623, 4);
    expect(Math.round(seriesWinChance(0.61, 3) * 100)).toBe(66);
  });
  it("gives 0.70 for a best of 5 at 0.61", () => {
    expect(Math.round(seriesWinChance(0.61, 5) * 100)).toBe(70);
  });
  it("matches the closed form p^2 (3 - 2p) for a best of 3", () => {
    for (const p of [0.1, 0.35, 0.5, 0.77, 0.95]) expect(seriesWinChance(p, 3)).toBeCloseTo(p * p * (3 - 2 * p), 12);
  });
  it("is symmetric: both teams' series chances add up to 1", () => {
    for (const bestOf of [1, 3, 5] as const) {
      for (const p of [0.2, 0.5, 0.64]) expect(seriesWinChance(p, bestOf) + seriesWinChance(1 - p, bestOf)).toBeCloseTo(1, 12);
    }
  });
});

describe("winRaceChance", () => {
  it("is 1 when no maps are needed and 0 when the other team needs none", () => {
    expect(winRaceChance(0.3, 0, 2)).toBe(1);
    expect(winRaceChance(0.9, 2, 0)).toBe(0);
  });
});

describe("seriesChanceWithCurrentMap", () => {
  it("equals the plain series chance before the draft, when both chances are the same", () => {
    expect(seriesChanceWithCurrentMap({ pCurrentMap: 0.581, pLaterMaps: 0.581, bestOf: 3 })).toBeCloseTo(seriesWinChance(0.581, 3), 12);
  });
  it("uses the pre-draft chance for later maps (sample: 61% now, 58.1% later)", () => {
    const p = seriesChanceWithCurrentMap({ pCurrentMap: 0.611, pLaterMaps: 0.581, bestOf: 3 });
    expect(p).toBeCloseTo(0.611 * (1 - 0.419 ** 2) + 0.389 * 0.581 ** 2, 12);
    expect(toPercent(p)).toBe(64);
  });
  it("takes the series score into account", () => {
    // 1-0 up in a best of 3: win this map, or lose it and win the decider.
    expect(seriesChanceWithCurrentMap({ pCurrentMap: 0.4, pLaterMaps: 0.5, bestOf: 3, score: [1, 0] })).toBeCloseTo(0.4 + 0.6 * 0.5, 12);
    expect(seriesChanceWithCurrentMap({ pCurrentMap: 0.4, pLaterMaps: 0.5, bestOf: 3, score: [2, 0] })).toBe(1);
    expect(seriesChanceWithCurrentMap({ pCurrentMap: 0.4, pLaterMaps: 0.5, bestOf: 3, score: [0, 2] })).toBe(0);
  });
  it("is the map chance for a best of 1", () => {
    expect(seriesChanceWithCurrentMap({ pCurrentMap: 0.7, pLaterMaps: 0.5, bestOf: 1 })).toBeCloseTo(0.7, 12);
  });
});

describe("whole percentages", () => {
  it("are the same seen from either team, for every chance with three decimals", () => {
    for (let i = 0; i <= 1000; i++) expect(percentPair(i / 1000)).toEqual(percentPair(1 - i / 1000).reverse());
    expect(percentPair(0.875)).toEqual([88, 12]);
  });
  it("rounds and clamps to 1..99", () => {
    expect(toPercent(0.611)).toBe(61);
    expect(toPercent(0)).toBe(1);
    expect(toPercent(0.004)).toBe(1);
    expect(toPercent(0.996)).toBe(99);
    expect(toPercent(1)).toBe(99);
  });
  it("always gives a pair that adds up to 100", () => {
    for (let i = 0; i <= 1000; i++) {
      const [a, b] = percentPair(i / 1000);
      expect(a + b).toBe(100);
      expect(a).toBeGreaterThanOrEqual(1);
      expect(b).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("confidence words (brief, section 9)", () => {
  it("follows the bands", () => {
    expect(confidenceWord(50)).toBe("coin flip");
    expect(confidenceWord(55)).toBe("coin flip");
    expect(confidenceWord(56)).toBe("slight edge");
    expect(confidenceWord(65)).toBe("slight edge");
    expect(confidenceWord(66)).toBe("favoured");
    expect(confidenceWord(80)).toBe("favoured");
    expect(confidenceWord(81)).toBe("strong favourite");
  });
  it("reads the same from the underdog's side", () => {
    expect(confidenceWord(39)).toBe(confidenceWord(61));
  });
});

describe("frequency words", () => {
  it("uses the nearest simple fraction", () => {
    expect(nearestFraction(0.64)).toEqual({ k: 2, n: 3 });
    expect(nearestFraction(0.61)).toEqual({ k: 3, n: 5 });
    expect(nearestFraction(0.76)).toEqual({ k: 3, n: 4 });
    expect(nearestFraction(0.97)).toEqual({ k: 19, n: 20 });
  });
  it("mirrors the fraction for the underdog, so both phrases add up", () => {
    expect(nearestFraction(0.36)).toEqual({ k: 1, n: 3 });
    expect(nearestFraction(0.39)).toEqual({ k: 2, n: 5 });
  });
  it("breaks a tie toward even", () => {
    expect(nearestFraction(0.55)).toEqual({ k: 1, n: 2 });
  });
  it("writes the phrase", () => {
    expect(frequencyPhrase(0.64)).toBe("2 times in 3");
    expect(frequencyPhrase(0.5)).toBe("1 time in 2");
    expect(frequencyPhrase(0.36, { one: "series", many: "series" })).toBe("1 series in 3");
  });
});

describe("20-cell strip", () => {
  it("rounds the shown percentage to twentieths", () => {
    expect(replayCells(64)).toBe(13);
    expect(replayCells(66)).toBe(13);
    expect(replayCells(50)).toBe(10);
    expect(replayCells(1)).toBe(1);
    expect(replayCells(99)).toBe(19);
    expect(replayCells(98)).toBe(19);
  });
});

describe("sentences", () => {
  it("writes the headline per confidence band", () => {
    expect(seriesHeadline("Brass Lanterns", 66)).toBe("Brass Lanterns are favoured: they win this series about 2 times in 3.");
    expect(seriesHeadline("Brass Lanterns", 64)).toBe("Brass Lanterns have a slight edge: they win this series about 2 times in 3.");
    expect(seriesHeadline("Brass Lanterns", 53)).toBe("A coin flip: Brass Lanterns win this series about 1 time in 2.");
    expect(seriesHeadline("Brass Lanterns", 50)).toBe("A coin flip: each team wins this series about 1 time in 2.");
    expect(seriesHeadline("Brass Lanterns", 91)).toBe("Brass Lanterns are strong favourites: they win this series about 9 times in 10.");
  });
  it("writes the underdog line", () => {
    expect(underdogLine("Velvet Syndicate", 36)).toBe("Velvet Syndicate still win about 1 series in 3.");
  });
  it("writes the map tile line", () => {
    expect(mapConfidenceLine("Brass Lanterns", 61)).toBe("Slight edge for Brass Lanterns.");
    expect(mapConfidenceLine("Brass Lanterns", 50)).toBe("A coin flip.");
  });
  it("never uses betting words", () => {
    const text = [seriesHeadline("A", 70), underdogLine("B", 30), mapConfidenceLine("A", 70)].join(" ");
    expect(text).not.toMatch(/odds|bet|€|\$|£/i);
  });
});

describe("points change", () => {
  it("shows ~0 when the shown percentage does not move", () => {
    expect(pointsChange(58, 58)).toBe("~0");
    expect(pointsChange(61, 58)).toBe("-3");
    expect(pointsChange(57, 59)).toBe("+2");
  });
});

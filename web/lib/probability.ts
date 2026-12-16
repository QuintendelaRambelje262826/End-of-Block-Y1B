/**
 * Rules for numbers and words (build brief, section 9). Pure functions, unit tested in tests/unit.
 * A chance is a number from 0 to 1 for team 1 (or for the team named), never a percentage.
 */

export type BestOf = 1 | 3 | 5;

function clamp01(p: number): number {
  return Math.min(1, Math.max(0, p));
}

function choose(n: number, k: number): number {
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i;
  return result;
}

/**
 * Chance that a team wins `need` maps before the other team wins `needOther`, when every map is won with
 * chance p and maps are independent: the sum over k from 0 to needOther - 1 of C(need - 1 + k, k) p^need (1 - p)^k.
 */
export function winRaceChance(p: number, need: number, needOther: number): number {
  if (need <= 0) return 1;
  if (needOther <= 0) return 0;
  const q = clamp01(p);
  let total = 0;
  for (let k = 0; k < needOther; k++) total += choose(need - 1 + k, k) * q ** need * (1 - q) ** k;
  return total;
}

/** Maps needed to win a series: first to (best of + 1) / 2. */
export function mapsToWin(bestOf: BestOf): number {
  return (bestOf + 1) / 2;
}

/**
 * Chance to win a best-of series when every map is won with chance p, maps independent (brief, section 9).
 * Bo1 returns p; Bo3 is p^2 (3 - 2p).
 */
export function seriesWinChance(p: number, bestOf: BestOf): number {
  const n = mapsToWin(bestOf);
  return winRaceChance(p, n, n);
}

/**
 * Series chance while a map is being drafted. The current map has its own chance, which includes the draft so
 * far; later maps use the chance before any draft, because their drafts have not happened yet. Using the
 * current map's chance for every map would count the draft's effect again on maps it does not apply to.
 * `score` is the series score before the current map.
 */
export function seriesChanceWithCurrentMap(args: {
  pCurrentMap: number;
  pLaterMaps: number;
  bestOf: BestOf;
  score?: readonly [number, number];
}): number {
  const { pCurrentMap, pLaterMaps, bestOf, score = [0, 0] } = args;
  const n = mapsToWin(bestOf);
  const need1 = n - score[0];
  const need2 = n - score[1];
  if (need1 <= 0) return 1;
  if (need2 <= 0) return 0;
  const p = clamp01(pCurrentMap);
  return p * winRaceChance(pLaterMaps, need1 - 1, need2) + (1 - p) * winRaceChance(pLaterMaps, need1, need2 - 1);
}

/**
 * A whole percentage for display: never decimals, never 0 or 100 (brief, section 9). Goes through whole
 * millionths first, so a half rounds up every time instead of whichever way floating-point error falls.
 */
export function toPercent(p: number): number {
  return Math.min(99, Math.max(1, Math.round(Math.round(clamp01(p) * 1e6) / 1e4)));
}

function snap(x: number): number {
  return Math.round(x * 1e9) / 1e9;
}

/**
 * Both teams' whole percentages, always adding up to 100. Rounded once, on the favourite's side, so a match and
 * its mirror (teams swapped) show exactly the same numbers; the snap removes floating-point noise from 1 - p.
 */
export function percentPair(pTeam1: number): [number, number] {
  const p = snap(clamp01(pTeam1));
  const q = snap(1 - p);
  const favourite = toPercent(Math.max(p, q));
  return p >= q ? [favourite, 100 - favourite] : [100 - favourite, favourite];
}

export type Confidence = "coin flip" | "slight edge" | "favoured" | "strong favourite";

/** The word that always sits beside a number, from the favourite's whole percentage. */
export function confidenceWord(favouritePercent: number): Confidence {
  const p = Math.max(favouritePercent, 100 - favouritePercent);
  if (p <= 55) return "coin flip";
  if (p <= 65) return "slight edge";
  if (p <= 80) return "favoured";
  return "strong favourite";
}

export type Fraction = { k: number; n: number };

/** The simple fractions a favourite's chance is described with. 19 in 20 covers chances above 92%. */
const FAVOURITE_FRACTIONS: readonly Fraction[] = [
  { k: 1, n: 2 },
  { k: 3, n: 5 },
  { k: 2, n: 3 },
  { k: 3, n: 4 },
  { k: 4, n: 5 },
  { k: 9, n: 10 },
  { k: 19, n: 20 },
];

/**
 * The nearest simple fraction to a chance. Below 50% it mirrors the favourite's fraction (2 in 3 becomes 1 in 3),
 * so the two teams' phrases always add up. A tie goes to the fraction closer to even.
 */
export function nearestFraction(p: number): Fraction {
  const q = clamp01(p);
  const fav = Math.max(q, 1 - q);
  let best = FAVOURITE_FRACTIONS[0];
  for (const f of FAVOURITE_FRACTIONS) {
    if (Math.abs(f.k / f.n - fav) < Math.abs(best.k / best.n - fav) - 1e-9) best = f;
  }
  return q >= 0.5 ? best : { k: best.n - best.k, n: best.n };
}

/** "2 times in 3", "1 series in 3", "1 map in 2". */
export function frequencyPhrase(p: number, unit: { one: string; many: string } = { one: "time", many: "times" }): string {
  const { k, n } = nearestFraction(p);
  return `${k} ${k === 1 ? unit.one : unit.many} in ${n}`;
}

/**
 * Cells for team 1 in the "played 20 times" strip, from the shown percentage so the two always agree. Never 0 or
 * 20, like the percentages never reach 0 or 100: the sentences below always give the underdog at least 1 in 20.
 */
export function replayCells(team1Percent: number): number {
  return Math.min(19, Math.max(1, Math.round(team1Percent / 5)));
}

/** The headline under the series numbers. Team names take a plural verb, as in British sport writing. */
export function seriesHeadline(favourite: string, favouritePercent: number): string {
  if (favouritePercent === 50) return "A coin flip: each team wins this series about 1 time in 2.";
  const phrase = frequencyPhrase(favouritePercent / 100);
  switch (confidenceWord(favouritePercent)) {
    case "coin flip":
      return `A coin flip: ${favourite} win this series about ${phrase}.`;
    case "slight edge":
      return `${favourite} have a slight edge: they win this series about ${phrase}.`;
    case "favoured":
      return `${favourite} are favoured: they win this series about ${phrase}.`;
    case "strong favourite":
      return `${favourite} are strong favourites: they win this series about ${phrase}.`;
  }
}

/** The underdog line, as readable as the headline: "Velvet Syndicate still win about 1 series in 3." */
export function underdogLine(underdog: string, underdogPercent: number): string {
  return `${underdog} still win about ${frequencyPhrase(underdogPercent / 100, { one: "series", many: "series" })}.`;
}

/** The map tile's first sentence: "Slight edge for Brass Lanterns." */
export function mapConfidenceLine(favourite: string, favouritePercent: number): string {
  if (favouritePercent === 50) return "A coin flip.";
  switch (confidenceWord(favouritePercent)) {
    case "coin flip":
      return `A coin flip, ${favourite} just ahead.`;
    case "slight edge":
      return `Slight edge for ${favourite}.`;
    case "favoured":
      return `${favourite} are favoured.`;
    case "strong favourite":
      return `${favourite} are strong favourites.`;
  }
}

/** A change in whole points between two shown percentages: "+2", "-3", or "~0" when the rounded values match. */
export function pointsChange(beforePercent: number, afterPercent: number): string {
  const d = afterPercent - beforePercent;
  if (d === 0) return "~0";
  return d > 0 ? `+${d}` : `${d}`;
}

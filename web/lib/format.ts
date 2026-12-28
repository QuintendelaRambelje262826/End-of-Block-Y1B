/**
 * Dates, counts and rank names in British English. Pure, unit tested.
 */
import type { Rank, Role } from "./schemas";
import type { RankInfo } from "./deadlock-api";

/** DLNS plays on Central European Time; the server renders that until the browser knows the viewer's zone. */
export const DLNS_TIME_ZONE = "Europe/Amsterdam";

function parts(iso: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const values: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).formatToParts(new Date(iso))) values[p.type] = p.value;
  return values;
}

/** A date without a time is stored as midnight UTC. A match that really started then looks the same in the data. */
const isOnlyDate = (iso: string) => new Date(iso).getTime() % 86_400_000 === 0;

/** "20 Nov 2026". A date without a time is the same day everywhere. */
export function formatDay(iso: string, timeZone = DLNS_TIME_ZONE): string {
  const v = parts(iso, isOnlyDate(iso) ? "UTC" : timeZone, { day: "numeric", month: "short", year: "numeric" });
  return `${v.day} ${v.month} ${v.year}`;
}

/** "Fri 18 Dec 2026, 21:00 CET". Some old matches only have a date: those get no time. */
export function formatMatchTime(iso: string, timeZone = DLNS_TIME_ZONE): string {
  if (isOnlyDate(iso)) return formatDay(iso);
  const v = parts(iso, timeZone, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  });
  return `${v.weekday} ${v.day} ${v.month} ${v.year}, ${v.hour}:${v.minute} ${v.timeZoneName}`;
}

/** A group of win chances: "60 to 70%", and "80% or more" for the last one. */
export function bandLabel(from: number, to: number): string {
  const low = Math.round(from * 100);
  return to >= 1 ? `${low}% or more` : `${low} to ${Math.round(to * 100)}%`;
}

/** "24,889" */
export function formatCount(n: number): string {
  return new Intl.NumberFormat("en-GB").format(n);
}

/** "Phantom 4"; tier 0 (Obscurus) has no subranks. */
export function rankName(rank: Rank, ranks: readonly RankInfo[]): string {
  const name = ranks.find((r) => r.tier === rank.tier)?.name ?? `Tier ${rank.tier}`;
  return rank.tier === 0 ? name : `${name} ${rank.subrank}`;
}

/** "31-15" */
export function wonLost(record: { won: number; lost: number }): string {
  return `${record.won}-${record.lost}`;
}

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Brass Lanterns'", "Velvet Syndicate's" */
export function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

/** With fewer maps than this, the site shows counts and no percentage. */
export const MIN_MAPS_FOR_RATE = 5;

/** A rate as a whole percentage, "46%", or null with too few maps. One map in 223 is "<1%", never "0%". */
export function ratePercent(part: number, whole: number): string | null {
  if (whole < MIN_MAPS_FOR_RATE) return null;
  const pct = (part / whole) * 100;
  if (part > 0 && Math.round(pct) === 0) return "<1%";
  if (part < whole && Math.round(pct) === 100) return ">99%";
  return `${Math.round(pct)}%`;
}

/** "11 maps, won 7 (64%)" */
export function mapsWon(maps: number, won: number): string {
  const rate = ratePercent(won, maps);
  return `${plural(maps, "map")}, won ${won}${rate ? ` (${rate})` : ""}`;
}

const PLURAL_ROLE: Record<Role, string> = { brawler: "brawlers", marksman: "marksmen", mystic: "mystics", healer: "healers", assassin: "assassins" };

/**
 * What a hero list says when search and role filter leave nothing: it names the role when one is chosen, so it
 * never blames the search for what the filter hides.
 */
export function noHeroesText(query: string, role: Role | "all"): string {
  const who = role === "all" ? "heroes" : PLURAL_ROLE[role];
  return query.trim() ? `No ${who} match "${query}".` : `No ${who} in the hero list.`;
}

/** "1st", "2nd", "3rd", "11th", "22nd" */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${suffix}`;
}

/** "3 maps", "1 map" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Heroes, rank badges and ranked hero win rates from the Deadlock API (deadlock-api.com, a community API, not
 * endorsed by Valve). Called on the server only and cached for a day, so the site sends few requests.
 * When the API can't be reached, heroes and ranks come from the fallback files in data/ (names and image URLs
 * only; no hero art is stored in this repo).
 */
import { z } from "zod";
import heroesFallback from "@/data/heroes.fallback.json";
import ranksFallback from "@/data/ranks.fallback.json";
import { RoleSchema, type Role } from "./schemas";
import { imageHost } from "./security";

const API = "https://api.deadlock-api.com";
const DAY = 86_400;
const TIMEOUT_MS = 8000;

export type Hero = { id: number; name: string; role: Role; icon: string; card: string };
export type RankInfo = { tier: number; name: string; badge: string | null };
/** Ranked games won and played per hero id. */
export type RankedHeroStats = Record<string, { wins: number; matches: number }>;

/** Only images from the Deadlock API's bucket: next/image is allowed to load nothing else. */
const bucketUrl = z
  .string()
  .refine((u) => /^https:\/\/[^/]+\/assets-api-res\/images\/(heroes|ranks)\/[^?#]+$/.test(u) && u.startsWith(`https://${imageHost}/`));

const HeroSchema = z.object({ id: z.number().int().positive(), name: z.string().min(1), role: RoleSchema, icon: bucketUrl, card: bucketUrl });
const RankInfoSchema = z.object({ tier: z.number().int().min(0).max(11), name: z.string().min(1), badge: bucketUrl.nullable() });

const ApiHeroSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  hero_type: z.string().nullish(),
  player_selectable: z.boolean().optional(),
  disabled: z.boolean().optional(),
  images: z.object({ icon_image_small_webp: z.string().optional(), icon_hero_card_webp: z.string().optional() }),
});

const ApiRankSchema = z.object({
  tier: z.number().int(),
  name: z.string(),
  images: z.object({ large_webp: z.string().optional() }),
});

const ApiHeroStatsSchema = z.array(z.object({ hero_id: z.number().int(), wins: z.number().int(), matches: z.number().int() }));

function byName(a: Hero, b: Hero) {
  return a.name.localeCompare(b.name);
}

export function fallbackHeroes(): Hero[] {
  return z.array(HeroSchema).parse(heroesFallback.heroes).sort(byName);
}

export function fallbackRanks(): RankInfo[] {
  return z.array(RankInfoSchema).parse(ranksFallback.ranks);
}

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(`${API}${path}`, { next: { revalidate: DAY }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Deadlock API ${path} answered ${res.status}`);
  return res.json();
}

/** All playable heroes, sorted by name. */
export async function getHeroes(): Promise<Hero[]> {
  try {
    const raw = z.array(ApiHeroSchema).parse(await getJson("/v1/assets/heroes?only_active=true"));
    const heroes = raw
      .filter((h) => h.player_selectable !== false && !h.disabled)
      .map((h) => HeroSchema.safeParse({ id: h.id, name: h.name, role: h.hero_type, icon: h.images.icon_image_small_webp, card: h.images.icon_hero_card_webp }))
      .flatMap((r) => (r.success ? [r.data] : []));
    // A short list means the API changed shape; the fallback is safer than half a hero pool.
    if (heroes.length < 30) throw new Error(`Only ${heroes.length} usable heroes from the Deadlock API`);
    return heroes.sort(byName);
  } catch (error) {
    console.error("Using fallback heroes:", error instanceof Error ? error.message : error);
    return fallbackHeroes();
  }
}

/** Rank names and badges, tier 0 (Obscurus) to 11 (Eternus). */
export async function getRanks(): Promise<RankInfo[]> {
  try {
    const raw = z.array(ApiRankSchema).parse(await getJson("/v1/assets/ranks"));
    const ranks = raw.map((r) => RankInfoSchema.parse({ tier: r.tier, name: r.name, badge: bucketUrl.safeParse(r.images.large_webp).success ? r.images.large_webp : null }));
    if (ranks.length < 12) throw new Error(`Only ${ranks.length} ranks from the Deadlock API`);
    return ranks.sort((a, b) => a.tier - b.tier);
  } catch (error) {
    console.error("Using fallback ranks:", error instanceof Error ? error.message : error);
    return fallbackRanks();
  }
}

/**
 * Ranked win rates per hero over the last 30 days, in games where both teams averaged Phantom 1 or higher
 * (badge 91). Null when the API can't be reached: the page then says so instead of showing old numbers.
 */
export async function getRankedHeroStats(): Promise<RankedHeroStats | null> {
  try {
    const rows = ApiHeroStatsSchema.parse(await getJson("/v1/analytics/hero-stats?min_average_badge=91&match_mode=ranked"));
    return Object.fromEntries(rows.map((r) => [String(r.hero_id), { wins: r.wins, matches: r.matches }]));
  } catch (error) {
    console.error("No ranked hero stats:", error instanceof Error ? error.message : error);
    return null;
  }
}

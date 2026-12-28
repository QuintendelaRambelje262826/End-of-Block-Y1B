/**
 * The pure half of scripts/import-data.ts: checks the export of the data part, adds the derived stats and the players'
 * ranks, and returns the dataset the site reads (data/dlns.json). Unit tested; the script only does the
 * reading, fetching and writing.
 */
import { z } from "zod";
import { deriveHeroStats, deriveTeamStats, draftedMapCount } from "./derive";
import { DatasetSchema, MatchSchema, PlayerSchema, TeamSchema, type Dataset, type ModelExport, type Rank } from "./schemas";
import { isFinished } from "./teams";
import type { WinModel } from "./win-model";

/** What data/site/export.json holds. See data/README.md. */
export const ExportSchema = z.object({
  teams: z.array(TeamSchema).min(2),
  players: z.array(PlayerSchema),
  matches: z.array(MatchSchema),
});
export type ExportData = z.infer<typeof ExportSchema>;

/** Steam64 ids count from this number; the Deadlock API wants the 32-bit account id (SteamID3). */
export const STEAM64_OFFSET = BigInt("76561197960265728");

export function accountId(steam64: string): number {
  if (!/^\d{17}$/.test(steam64)) throw new Error(`"${steam64}" is not a Steam64 id`);
  const id = BigInt(steam64) - STEAM64_OFFSET;
  if (id <= BigInt(0) || id > BigInt(0xffffffff)) throw new Error(`"${steam64}" is outside the Steam64 range for players`);
  return Number(id);
}

/** Tier and subrank by account id. */
export type RankLookup = Map<number, Rank>;

const AccountRankSchema = z.object({
  account_id: z.number().int().nonnegative(),
  rank: z.number().int().nonnegative(),
  subrank: z.number().int().nonnegative(),
});

/**
 * Reads the Deadlock API's batch rank answer (GET /v1/players/rank). Unranked players (rank 0) and rows that
 * don't fit the rank scale are left out, so the site shows "Rank unknown" for them. Throws when it is no list at all.
 */
export function parseRanks(json: unknown): RankLookup {
  if (!Array.isArray(json)) throw new Error("The Deadlock API's answer for ranks is not a list");
  const lookup: RankLookup = new Map();
  for (const row of json) {
    const parsed = AccountRankSchema.safeParse(row);
    if (!parsed.success) continue;
    const { account_id, rank, subrank } = parsed.data;
    if (rank >= 1 && rank <= 11 && subrank >= 1 && subrank <= 6) lookup.set(account_id, { tier: rank, subrank });
  }
  return lookup;
}

/**
 * Throws when the export, the model and what the model said about old maps don't belong together. Then the site would
 * show the track record of another model, or a chance next to the wrong match.
 */
export function checkSameBuild(data: Pick<ExportData, "teams" | "matches">, model: Pick<WinModel, "modelVersion" | "teams">, { trackRecord, maps }: ModelExport) {
  const newTeams = data.teams.filter((team) => !Object.hasOwn(model.teams, team.id)).map((team) => team.id);
  if (newTeams.length > 0) throw new Error(`The model doesn't know these teams, so build it again: ${newTeams.join(", ")}`);
  if (trackRecord.modelVersion !== model.modelVersion) {
    throw new Error(`The track record is of model ${trackRecord.modelVersion}, but the model is ${model.modelVersion}`);
  }
  const tested = maps.filter((map) => map.inTestSet).length;
  if (tested !== trackRecord.testMaps) throw new Error(`The track record has ${trackRecord.testMaps} test maps, but there are chances for ${tested}`);
  const played = new Set(data.matches.flatMap((match) => match.maps.map((map) => `${match.id} map ${map.mapNumber}`)));
  const unknown = maps.map((map) => `${map.matchId} map ${map.mapNumber}`).filter((map) => !played.has(map));
  if (unknown.length > 0) throw new Error(`The model has chances for maps that are not in the export: ${unknown.join(", ")}`);
}

export type BuildOptions = {
  /** When the file was made, as an ISO date-time. */
  generatedAt: string;
  /** Only derive stats from matches on or after this date (the season start). */
  since?: string;
  /** Ranks from the Deadlock API; they replace any rank in the export. */
  ranks?: RankLookup;
  /** Marks the result as sample data with fictional teams (scripts/make-sample.ts). */
  sample?: boolean;
};

/** The dataset for data/dlns.json. Throws with zod's issues when the result breaks the schema. */
export function buildDataset(data: ExportData, options: BuildOptions): Dataset {
  // The Steam id only serves to look up the rank: the site doesn't need it, so it stays out of the result.
  const players = data.players.map(({ steamId, ...player }) => {
    const rank = steamId ? options.ranks?.get(accountId(steamId)) : undefined;
    return rank ? { ...player, rank } : player;
  });
  const latest = data.matches.filter((m) => isFinished(m)).sort((a, b) => b.start.localeCompare(a.start))[0];
  return DatasetSchema.parse({
    sample: options.sample ?? false,
    ...(latest ? { dataUpTo: latest.start } : {}),
    generatedAt: options.generatedAt,
    ...(options.since ? { seasonStart: options.since } : {}),
    teams: data.teams,
    players,
    matches: data.matches,
    teamStats: deriveTeamStats(data.teams, data.matches, { since: options.since }),
    heroStats: deriveHeroStats(data.matches, { since: options.since }),
    draftedMaps: draftedMapCount(data.matches, { since: options.since }),
  });
}

/**
 * Brings the files of the data and model parts into the site. Run from the web folder:
 *
 *   pnpm import-data [--since 2026-08-01] [--no-ranks]
 *
 *   ../data/site/export.json        ->  data/dlns.json, with the stats of every team and hero worked out
 *   ../data/site/model-export.json  ->  data/model-export.json
 *   ../service/model.json           ->  data/model.json
 *
 * --since     the season start: the stats only count matches from this date
 * --no-ranks  leave out the players' ranks, which come from the Deadlock API
 *
 * All files are checked first (data/README.md has the rules). With a mistake in one of them, nothing is written.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { z } from "zod";
import { formatDay, plural } from "../lib/format";
import { ExportSchema, accountId, buildDataset, checkSameBuild, parseRanks, type RankLookup } from "../lib/importer";
import { ModelExportSchema } from "../lib/schemas";
import { WinModelSchema } from "../lib/win-model";
import { writeJson } from "./json-file";

const RANK_API = "https://api.deadlock-api.com/v1/players/rank";
/** Each account counts against the API's rate limit, so ask for 100 at a time. */
const BATCH = 100;

function read<T extends z.ZodType>(file: string, schema: T): z.infer<T> {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`${file} can't be read: ${error instanceof Error ? error.message : error}`);
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.slice(0, 20).map((issue) => `  ${issue.path.join(".") || "(root)"}: ${issue.message}`);
  throw new Error([`${file} is not in the right format:`, ...issues].join("\n"));
}

async function fetchRanks(ids: number[]): Promise<RankLookup> {
  const ranks: RankLookup = new Map();
  for (let i = 0; i < ids.length; i += BATCH) {
    const batch = ids.slice(i, i + BATCH);
    const res = await fetch(`${RANK_API}?account_ids=${batch.join(",")}`, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Deadlock API answered ${res.status} for ranks`);
    for (const [id, rank] of parseRanks(await res.json())) ranks.set(id, rank);
  }
  if (ids.length > 0 && ranks.size === 0) throw new Error("The Deadlock API has no rank for any player. Try again later, or use --no-ranks");
  console.log(`${ranks.size} of ${ids.length} players have a current rank.`);
  return ranks;
}

async function main() {
  const { values } = parseArgs({ options: { since: { type: "string", default: "2026-08-01" }, "no-ranks": { type: "boolean", default: false } } });

  const exported = read("../data/site/export.json", ExportSchema);
  const modelExport = read("../data/site/model-export.json", ModelExportSchema);
  const winModel = read("../service/model.json", WinModelSchema);
  checkSameBuild(exported, winModel, modelExport);

  const steamIds = exported.players.flatMap((player) => (player.steamId ? [accountId(player.steamId)] : []));
  const ranks = values["no-ranks"] ? undefined : await fetchRanks([...new Set(steamIds)]);
  const dataset = buildDataset(exported, { generatedAt: new Date().toISOString(), since: new Date(values.since).toISOString(), ranks });

  writeJson("data/dlns.json", dataset);
  writeJson("data/model-export.json", modelExport);
  writeJson("data/model.json", winModel);
  console.log(
    `The site now has ${plural(dataset.teams.length, "team")}, ${plural(dataset.players.length, "player")} and ${plural(dataset.matches.length, "match", "matches")}` +
      `${dataset.dataUpTo ? `, up to ${formatDay(dataset.dataUpTo)}` : ""}, and model ${winModel.modelVersion}.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

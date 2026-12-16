/**
 * Turns Person A's export into data/dlns.json, the file the site reads (build brief, section 4).
 *
 *   pnpm import-data <export.json> [--since 2026-08-01] [--ranks] [--out data/dlns.json]
 *
 * --since  only count matches from this date in the derived stats (the season start)
 * --ranks  fetch every player's rank from the Deadlock API (needs players' Steam64 ids)
 * --out    where to write; data/dlns.json by default
 *
 * The export's format is described in data/README.md. Nothing is written when the export or the result
 * fails validation.
 */
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { ExportSchema, accountId, buildDataset, parseRanks, type RankLookup } from "../lib/importer";

const RANK_API = "https://api.deadlock-api.com/v1/players/rank";
/** Each account counts against the API's rate limit, so ask for 100 at a time. */
const BATCH = 100;

async function fetchRanks(ids: number[]): Promise<RankLookup> {
  const ranks: RankLookup = new Map();
  for (let i = 0; i < ids.length; i += BATCH) {
    const batch = ids.slice(i, i + BATCH);
    const res = await fetch(`${RANK_API}?account_ids=${batch.join(",")}`, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Deadlock API answered ${res.status} for ranks`);
    for (const [id, rank] of parseRanks(await res.json())) ranks.set(id, rank);
  }
  return ranks;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      since: { type: "string" },
      ranks: { type: "boolean", default: false },
      out: { type: "string", default: "data/dlns.json" },
    },
  });
  const input = positionals[0];
  if (!input) {
    console.error("Usage: pnpm import-data <export.json> [--since YYYY-MM-DD] [--ranks] [--out data/dlns.json]");
    process.exit(2);
  }

  const parsed = ExportSchema.safeParse(JSON.parse(await readFile(input, "utf8")));
  if (!parsed.success) {
    console.error(`${input} does not match the export format (data/README.md):`);
    for (const issue of parsed.error.issues.slice(0, 20)) console.error(`  ${issue.path.join(".") || "(root)"}: ${issue.message}`);
    process.exit(1);
  }

  let ranks: RankLookup | undefined;
  if (values.ranks) {
    const ids = [...new Set(parsed.data.players.flatMap((p) => (p.steamId ? [accountId(p.steamId)] : [])))];
    ranks = await fetchRanks(ids);
    console.log(`Ranks: ${ranks.size} of ${ids.length} players have a current rank.`);
  }

  const since = values.since ? new Date(values.since).toISOString() : undefined;
  const dataset = buildDataset(parsed.data, { generatedAt: new Date().toISOString(), since, ranks });
  await writeFile(values.out, `${JSON.stringify(dataset, null, 2)}\n`);

  const drafted = dataset.matches.flatMap((m) => m.maps).filter((map) => map.steps.length > 0).length;
  console.log(
    `Wrote ${values.out}: ${dataset.teams.length} teams, ${dataset.players.length} players, ${dataset.matches.length} matches, ` +
      `${drafted} ${drafted === 1 ? "map" : "maps"} with a draft, ${dataset.dataUpTo ? `data up to ${dataset.dataUpTo}` : "no finished match yet"}.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

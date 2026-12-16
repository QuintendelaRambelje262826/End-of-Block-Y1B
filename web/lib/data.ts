/**
 * The dataset from Person A and the model export from Person C, validated when the server starts or the site
 * builds. Until scripts/import-data.ts writes data/dlns.json and Person C delivers an export, these are the
 * sample files with fictional teams (data/sample/), which repeat the numbers of the chosen design.
 */
import sampleDataset from "@/data/sample/dlns.json";
import sampleExport from "@/data/sample/model-export.json";
import { DatasetSchema, ModelExportSchema, type Dataset, type ModelExport } from "./schemas";
import { currentMapOf, type MatchLite } from "./teams";

export const dataset: Dataset = DatasetSchema.parse(sampleDataset);
export const modelExport: ModelExport = ModelExportSchema.parse(sampleExport);

/** Matches without the drafts of finished maps: what the Predict page needs in the browser. */
export function matchesLite(): MatchLite[] {
  return dataset.matches.map((m) => {
    const lite: MatchLite = {
      id: m.id,
      start: m.start,
      division: m.division,
      shift: m.shift,
      round: m.round,
      bestOf: m.bestOf,
      team1Id: m.team1Id,
      team2Id: m.team2Id,
      score: m.score,
      slmnUrl: m.slmnUrl,
    };
    const current = currentMapOf(m);
    if (current) lite.currentMap = current;
    return lite;
  });
}

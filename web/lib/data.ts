/**
 * The site's data files, checked when the server starts or the site builds. `pnpm import-data` writes the real ones;
 * the tests set DATASET=sample, for made-up teams whose numbers never change.
 */
import realDataset from "@/data/dlns.json";
import realExport from "@/data/model-export.json";
import realModel from "@/data/model.json";
import sampleDataset from "@/data/sample/dlns.json";
import sampleExport from "@/data/sample/model-export.json";
import sampleModel from "@/data/sample/model.json";
import { DatasetSchema, ModelExportSchema, type Dataset, type ModelExport } from "./schemas";
import { liteWithCurrentMap, type MatchLite } from "./teams";
import { WinModelSchema, type WinModel } from "./win-model";

const useSample = process.env.DATASET === "sample";

export const dataset: Dataset = DatasetSchema.parse(useSample ? sampleDataset : realDataset);
export const modelExport: ModelExport = ModelExportSchema.parse(useSample ? sampleExport : realExport);
export const winModel: WinModel = WinModelSchema.parse(useSample ? sampleModel : realModel);

/** All matches, small enough for the browser: only the map being drafted keeps its draft. */
export function matchesLite(): MatchLite[] {
  return dataset.matches.map(liteWithCurrentMap);
}

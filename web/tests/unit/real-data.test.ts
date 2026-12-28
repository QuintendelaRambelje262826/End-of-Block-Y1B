import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import realDataset from "@/data/dlns.json";
import realExport from "@/data/model-export.json";
import realModel from "@/data/model.json";
import { DEFAULT_ORDERS, parsePickBanOrder, swapSides, type DraftStep } from "@/lib/draft";
import { ExportSchema, buildDataset, checkSameBuild } from "@/lib/importer";
import { DatasetSchema, ModelExportSchema } from "@/lib/schemas";
import { WinModelSchema } from "@/lib/win-model";

/** The files that go online. The other tests use the made-up season. */
const dataset = DatasetSchema.parse(realDataset);
const modelExport = ModelExportSchema.parse(realExport);
const model = WinModelSchema.parse(realModel);
const fromProject = (file: string): unknown => JSON.parse(readFileSync(`../${file}`, "utf8"));

describe("the site's real data", () => {
  it("is real, and its three files belong together", () => {
    expect(dataset.sample).toBe(false);
    expect(() => checkSameBuild(dataset, model, modelExport)).not.toThrow();
  });
  it("holds the newest matches, with statistics made by the code of today (if not: run import-data)", () => {
    const { generatedAt, seasonStart } = realDataset;
    const again = buildDataset(ExportSchema.parse(fromProject("data/site/export.json")), { generatedAt, since: seasonStart });
    // The ranks come from the Deadlock API. The file itself is compared, so a Steam id in it would show up here too.
    const players = realDataset.players.map(({ rank: _rank, ...player }: { rank?: unknown }) => player);
    expect({ ...realDataset, players }).toEqual(again);
  });
  it("holds the newest model of the project (if not: run import-data)", () => {
    expect(model).toEqual(WinModelSchema.parse(fromProject("service/model.json")));
    expect(modelExport).toEqual(ModelExportSchema.parse(fromProject("data/site/model-export.json")));
  });
  it("only has drafts in the two orders of DLNS, with either team starting", () => {
    const order = (steps: DraftStep[]) => steps.map((s) => `${s.action}${s.team}`).join();
    const known = new Set(Object.values(DEFAULT_ORDERS).flatMap((text) => [order(parsePickBanOrder(text)), order(swapSides(parsePickBanOrder(text)))]));
    const drafts = dataset.matches.flatMap((m) => m.maps).filter((map) => map.steps.length > 0);
    expect(drafts.length).toBeGreaterThan(0);
    expect(drafts.filter((map) => !known.has(order(map.steps)))).toEqual([]);
  });
});

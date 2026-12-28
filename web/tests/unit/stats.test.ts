import { describe, expect, it } from "vitest";
import { modelExport } from "@/lib/data";
import { rangesOverlap, wilson } from "@/lib/stats";

const percents = (range: readonly number[]) => range.map((x) => Math.round(x * 100));

describe("the likely ranges of the track record", () => {
  it("are 60 to 74% for the sample's model and 57 to 71% for always team 1, so they overlap", () => {
    const { modelCorrect, baselineCorrect, testMaps } = modelExport.trackRecord;
    const model = wilson(modelCorrect, testMaps);
    const baseline = wilson(baselineCorrect, testMaps);
    expect([percents(model), percents(baseline)]).toEqual([
      [60, 74],
      [57, 71],
    ]);
    expect(rangesOverlap(model, baseline)).toBe(true);
  });
  it("say nothing without maps", () => {
    expect(wilson(0, 0)).toEqual([0, 1]);
  });
});

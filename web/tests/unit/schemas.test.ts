import { describe, expect, it } from "vitest";
import sampleDataset from "@/data/sample/dlns.json";
import sampleExport from "@/data/sample/model-export.json";
import { DatasetSchema, MatchSchema, ModelExportSchema, PredictionSchema, PredictRequestSchema, TrackRecordSchema } from "@/lib/schemas";

const clone = <T,>(x: T): T => structuredClone(x);

describe("the sample files", () => {
  it("pass their schemas", () => {
    expect(DatasetSchema.safeParse(sampleDataset).success).toBe(true);
    expect(ModelExportSchema.safeParse(sampleExport).success).toBe(true);
  });
});

describe("DatasetSchema rejects a broken dataset (brief, section 14)", () => {
  it("rejects a match against an unknown team", () => {
    const d = clone(sampleDataset);
    d.matches[0].team2Id = "nobody";
    expect(DatasetSchema.safeParse(d).success).toBe(false);
  });
  it("rejects a draft with a hero twice", () => {
    const d = clone(sampleDataset);
    d.matches[0].maps[0].steps[1].heroId = 13;
    const result = DatasetSchema.safeParse(d);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toMatch(/twice/);
  });
  it("rejects a draft with a gap", () => {
    const d = clone(sampleDataset);
    delete (d.matches[0].maps[0].steps[3] as { heroId?: number }).heroId;
    expect(DatasetSchema.safeParse(d).success).toBe(false);
  });
  it("rejects a draft of the wrong length", () => {
    const d = clone(sampleDataset);
    d.matches[0].maps[0].steps.pop();
    expect(DatasetSchema.safeParse(d).success).toBe(false);
  });
  it("rejects a team code that is not 2 to 5 capitals", () => {
    const d = clone(sampleDataset);
    d.teams[0].code = "brass";
    expect(DatasetSchema.safeParse(d).success).toBe(false);
  });
});

describe("PredictionSchema rejects a broken model answer (brief, section 14)", () => {
  const good = {
    modelVersion: "test",
    pTeam1Map: 0.61,
    rangeTeam1Map: [0.54, 0.68],
    beforeDraft: { pTeam1Map: 0.58 },
    reasons: [{ label: "DLNS rating gap", points: 6 }],
    dataCounts: { team1Maps: 46, team2Maps: 44, meetings: 4 },
  };
  it("accepts a good answer", () => {
    expect(PredictionSchema.safeParse(good).success).toBe(true);
  });
  it("rejects a percentage instead of a chance", () => {
    expect(PredictionSchema.safeParse({ ...good, pTeam1Map: 61 }).success).toBe(false);
  });
  it("rejects a range that does not contain the chance", () => {
    expect(PredictionSchema.safeParse({ ...good, rangeTeam1Map: [0.7, 0.8] }).success).toBe(false);
  });
  it("rejects a missing field", () => {
    const { dataCounts: _dropped, ...rest } = good;
    void _dropped;
    expect(PredictionSchema.safeParse(rest).success).toBe(false);
  });
});

describe("TrackRecordSchema", () => {
  it("rejects bins that do not add up to the totals", () => {
    const t = clone(sampleExport.trackRecord);
    t.modelCorrect = 70;
    expect(TrackRecordSchema.safeParse(t).success).toBe(false);
  });
});

describe("PredictRequestSchema", () => {
  it("rejects the same team twice", () => {
    const req = { team1Id: "a", team2Id: "a", bestOf: 3, mapNumber: 1, draft: { format: "3-ban", steps: [] } };
    expect(PredictRequestSchema.safeParse(req).success).toBe(false);
  });
});

describe("map numbers", () => {
  it("refuses two maps with the same number, or a map the format does not have", () => {
    const finished = sampleDataset.matches.find((m) => m.id === "sample-shift-63")!;
    const twice = { ...finished, maps: [finished.maps[0], { ...finished.maps[1], mapNumber: 1 }, finished.maps[2]] };
    expect(MatchSchema.safeParse(twice).success).toBe(false);
    const fourth = { ...finished, maps: [...finished.maps.slice(0, 2), { ...finished.maps[2], mapNumber: 4 }] };
    expect(MatchSchema.safeParse(fourth).success).toBe(false);
    expect(MatchSchema.safeParse(finished).success).toBe(true);
  });
});

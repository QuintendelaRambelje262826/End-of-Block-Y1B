import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PredictionSchema, type Prediction, type PredictRequest } from "@/lib/schemas";
import { WinModelSchema, predictWith } from "@/lib/win-model";

/** Made by tests/test_model_contract.py in the project folder, with the answers of service/win_model.py. */
type Contract = { model: unknown; cases: { question: PredictRequest; answer: Prediction }[] };
const contract = JSON.parse(readFileSync("../tests/fixtures/model_contract.json", "utf8")) as Contract;
const model = WinModelSchema.parse(contract.model);

describe("the site's copy of the model", () => {
  it.each(contract.cases)("gives the same answer as service/win_model.py: $question.team1Id against $question.team2Id", ({ question, answer }) => {
    expect(predictWith(model, question)).toEqual(answer);
  });
  it("gives answers in the format of the site", () => {
    for (const { question } of contract.cases) expect(PredictionSchema.safeParse(predictWith(model, question)).success).toBe(true);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PredictRequest } from "@/lib/schemas";
import { WinModelSchema, predictWith } from "@/lib/win-model";

/** Made by tests/test_model_contract.py in the project folder, with the answers of service/win_model.py. */
type Contract = { model: unknown; cases: { question: PredictRequest; answer: object }[] };
const contract = JSON.parse(readFileSync("../tests/fixtures/model_contract.json", "utf8")) as Contract;
const model = WinModelSchema.parse(contract.model);

describe("the site's copy of the model", () => {
  it.each(contract.cases)("gives the same answer as service/win_model.py: $question.team1Id against $question.team2Id", ({ question, answer }) => {
    // The answer holds more: the points per reason and per suggestion, which only the service gives.
    expect(answer).toMatchObject(predictWith(model, question));
  });
  it("treats every id it doesn't know as a new team, also a word that JavaScript knows", () => {
    const [{ question }] = contract.cases;
    for (const team2Id of ["never-seen", "constructor", "__proto__"]) {
      expect(predictWith(model, { ...question, team2Id }).dataCounts).toMatchObject({ team2Maps: 0, meetings: 0 });
    }
  });
});

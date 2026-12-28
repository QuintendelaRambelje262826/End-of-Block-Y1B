/**
 * Win chances for the pages and for POST /api/predict. The site has the model built in (lib/win-model.ts); with
 * MODEL_URL set it asks the prediction service first (service/README.md) and only falls back to its own copy.
 */
import { winModel } from "./data";
import { emptyDraft, formatOf } from "./draft";
import { PredictionSchema, type Prediction, type PredictRequest } from "./schemas";
import type { MatchLite } from "./teams";
import { predictWith } from "./win-model";

const TIMEOUT_MS = 3000;

/** The service's answer, or undefined when there is no service, it fails, or its answer is broken. */
async function askService(request: PredictRequest): Promise<Prediction | undefined> {
  const url = process.env.MODEL_URL?.trim().replace(/\/+$/, "");
  if (!url) return undefined;
  try {
    const res = await fetch(`${url}/predict`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.ok) return PredictionSchema.parse(await res.json());
    console.error(`The prediction service answered ${res.status}`);
  } catch (error) {
    console.error("No answer from the prediction service:", error instanceof Error ? error.message : error);
  }
  return undefined;
}

export async function predict(request: PredictRequest): Promise<Prediction> {
  return (await askService(request)) ?? predictWith(winModel, request);
}

/** The win chance of an open match, with its draft as it stands now. */
export function predictMatch(match: MatchLite): Promise<Prediction> {
  const { id, team1Id, team2Id, bestOf, currentMap } = match;
  const steps = currentMap?.steps ?? emptyDraft("3-ban");
  return predict({ matchId: id, team1Id, team2Id, bestOf, mapNumber: currentMap?.mapNumber ?? 1, draft: { format: formatOf(steps), steps } });
}

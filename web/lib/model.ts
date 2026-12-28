/** Win chances for the pages and for POST /api/predict, from the model that is built into the site. */
import { winModel } from "./data";
import { emptyDraft, formatOf } from "./draft";
import type { Prediction, PredictRequest } from "./schemas";
import type { MatchLite } from "./teams";
import { predictWith } from "./win-model";

export function predict(request: PredictRequest): Prediction {
  return predictWith(winModel, request);
}

/** The win chance of an open match, with its draft as it stands now. */
export function predictMatch({ team1Id, team2Id, currentMap }: MatchLite): Prediction {
  const steps = currentMap?.steps ?? emptyDraft("3-ban");
  return predict({ team1Id, team2Id, draft: { format: formatOf(steps), steps } });
}

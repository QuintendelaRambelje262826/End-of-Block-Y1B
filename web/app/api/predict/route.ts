import { predict } from "@/lib/model";
import { PredictRequestSchema } from "@/lib/schemas";

/**
 * POST /api/predict: the browser's only way to the model (build brief, section 5). The body is checked here,
 * the model's answer in lib/model.ts. On failure: 503 {"error":"model_unavailable"}, with `detail` saying whether
 * the service failed ("unavailable"), or the JSON fallback has no win chance for this draft ("not_covered") or no
 * map for these two teams at all ("no_pair").
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_request", detail: "The body is not JSON." }, { status: 400 });
  }
  const parsed = PredictRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_request", detail: parsed.error.issues.slice(0, 3).map((i) => i.message) }, { status: 400 });
  }
  const outcome = await predict(parsed.data);
  if (!outcome.ok) {
    return Response.json({ error: "model_unavailable", detail: outcome.reason }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  return Response.json(outcome.prediction, { headers: { "cache-control": "no-store", "x-prediction-source": outcome.source } });
}

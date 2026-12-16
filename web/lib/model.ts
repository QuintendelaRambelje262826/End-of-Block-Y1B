/**
 * The site's only door to Person C's model. Route handlers and server components call `predict`; the browser
 * never talks to MODEL_URL directly (build brief, section 12).
 */
import { modelExport } from "./data";
import { predictionFromExport } from "./fallback";
import { PredictionSchema, TrackRecordSchema, type Prediction, type PredictRequest, type TrackRecord } from "./schemas";

export type PredictOutcome =
  | { ok: true; prediction: Prediction; source: "model" | "export" }
  /** "unavailable": the model service failed or gave a broken answer. "not_covered": no service, and the export has no win chance for this draft. */
  | { ok: false; reason: "unavailable" | "not_covered" };

const TIMEOUT_MS = 3000;

function modelUrl(): string {
  return (process.env.MODEL_URL ?? "").trim().replace(/\/+$/, "");
}

/** True when a live model service is configured. */
export function hasLiveModel(): boolean {
  return modelUrl() !== "";
}

export async function predict(req: PredictRequest, options: { revalidate?: number } = {}): Promise<PredictOutcome> {
  const base = modelUrl();
  if (base) {
    try {
      const res = await fetch(`${base}/predict`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(req),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        ...(options.revalidate ? { next: { revalidate: options.revalidate } } : { cache: "no-store" as const }),
      });
      if (res.ok) {
        const parsed = PredictionSchema.safeParse(await res.json());
        if (parsed.success) return { ok: true, prediction: parsed.data, source: "model" };
        console.error("Model answer failed validation", parsed.error.issues.slice(0, 5));
      } else {
        console.error(`Model service answered ${res.status}`);
      }
    } catch (error) {
      console.error("Model service unreachable", error instanceof Error ? error.message : error);
    }
    // The service failed: the export may still cover a recorded draft.
    const fromExport = predictionFromExport(modelExport, req);
    return fromExport ? { ok: true, prediction: fromExport, source: "export" } : { ok: false, reason: "unavailable" };
  }
  const fromExport = predictionFromExport(modelExport, req);
  return fromExport ? { ok: true, prediction: fromExport, source: "export" } : { ok: false, reason: "not_covered" };
}

/** The model's test results: from the service when there is one, otherwise from the export. */
export async function trackRecord(): Promise<TrackRecord> {
  const base = modelUrl();
  if (base) {
    try {
      const res = await fetch(`${base}/track-record`, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 3600 } });
      if (res.ok) {
        const parsed = TrackRecordSchema.safeParse(await res.json());
        if (parsed.success) return parsed.data;
      }
    } catch {
      // Fall through to the export.
    }
  }
  return modelExport.trackRecord;
}

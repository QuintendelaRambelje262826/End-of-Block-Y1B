/**
 * The site's only door to Person C's model. Route handlers and server components call `predict`; the browser
 * never talks to MODEL_URL directly (build brief, section 12).
 */
import { dataset, modelExport } from "./data";
import { lookupExport } from "./fallback";
import { PredictionSchema, TrackRecordSchema, type Prediction, type PredictRequest, type TrackRecord } from "./schemas";
import { isFinished } from "./teams";

/** Matches not finished yet: the only ones a what-if may take a chance from (lib/fallback.ts). */
const openMatchIds = new Set(dataset.matches.filter((m) => !isFinished(m)).map((m) => m.id));

export type PredictOutcome =
  | { ok: true; prediction: Prediction; source: "model" | "export" }
  /**
   * "unavailable": the model service failed or gave a broken answer. Without a service: "not_covered" when the
   * export has these teams but not this draft, "no_pair" when it has no map for these teams at all.
   */
  | { ok: false; reason: "unavailable" | "not_covered" | "no_pair" };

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
    const fromExport = lookupExport(modelExport, req, openMatchIds);
    return "prediction" in fromExport ? { ok: true, prediction: fromExport.prediction, source: "export" } : { ok: false, reason: "unavailable" };
  }
  const fromExport = lookupExport(modelExport, req, openMatchIds);
  if ("prediction" in fromExport) return { ok: true, prediction: fromExport.prediction, source: "export" };
  return { ok: false, reason: fromExport.miss === "no_pair" ? "no_pair" : "not_covered" };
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

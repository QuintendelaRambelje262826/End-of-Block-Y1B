import { modelExport } from "@/lib/data";

/** GET /api/track-record: the model's results on its test maps. */
export function GET() {
  return Response.json(modelExport.trackRecord);
}

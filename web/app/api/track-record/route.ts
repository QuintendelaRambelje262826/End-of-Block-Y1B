import { trackRecord } from "@/lib/model";

// Recomputed only when the model changes; an hour of caching is plenty.
export const revalidate = 3600;

export async function GET() {
  return Response.json(await trackRecord());
}

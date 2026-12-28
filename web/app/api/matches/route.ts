import { dataset } from "@/lib/data";
import { isMatchStatus, listMatches } from "@/lib/queries";

/** GET /api/matches, optionally ?status=upcoming or ?status=finished. Drafts are left out; see /api/matches/[id]. */
export function GET(request: Request) {
  const status = new URL(request.url).searchParams.get("status");
  if (status !== null && !isMatchStatus(status)) {
    return Response.json({ error: "invalid_request", detail: 'status must be "upcoming" or "finished"' }, { status: 400 });
  }
  return Response.json(listMatches(dataset, status ?? undefined));
}

import { dataset } from "@/lib/data";
import { listTeams } from "@/lib/queries";

// The data only changes with a new deploy, so the answer is built once (route handlers are dynamic by default).
export const dynamic = "force-static";

/** GET /api/teams: every team with its DLNS stats, highest rating first. */
export function GET() {
  return Response.json(listTeams(dataset));
}

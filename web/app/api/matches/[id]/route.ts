import { dataset } from "@/lib/data";
import { getMatch } from "@/lib/queries";

// No generateStaticParams: an unknown id must not leave a cached page behind. The lookup is a cheap find.

/** GET /api/matches/[id]: one match with its drafts and its teams' head to head before it (earlier meetings only). */
export async function GET(_request: Request, context: RouteContext<"/api/matches/[id]">) {
  const { id } = await context.params;
  const match = getMatch(dataset, id);
  return match ? Response.json(match) : Response.json({ error: "not_found" }, { status: 404 });
}

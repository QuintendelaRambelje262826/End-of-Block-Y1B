import { dataset } from "@/lib/data";
import { getTeam } from "@/lib/queries";

export function generateStaticParams() {
  return dataset.teams.map((t) => ({ id: t.id }));
}

/** GET /api/teams/[id]: one team with its roster, ranks and recent matches. */
export async function GET(_request: Request, context: RouteContext<"/api/teams/[id]">) {
  const { id } = await context.params;
  const team = getTeam(dataset, id);
  return team ? Response.json(team) : Response.json({ error: "not_found" }, { status: 404 });
}

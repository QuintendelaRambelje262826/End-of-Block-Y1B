import { getHeroes } from "@/lib/deadlock-api";

// Heroes change with game patches, not by the minute: cached for a day, like the Deadlock API call itself.
export const revalidate = 86400;

export async function GET() {
  return Response.json(await getHeroes());
}

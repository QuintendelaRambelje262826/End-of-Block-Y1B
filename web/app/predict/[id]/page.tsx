import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PredictPage } from "@/components/predict/PredictPage";
import { dataset, matchesLite } from "@/lib/data";
import { isFinished } from "@/lib/teams";

export const revalidate = 3600;

/** One page per open match; a finished match's link leads to its match page instead. */
export function generateStaticParams() {
  return dataset.matches.filter((m) => !isFinished(m)).map((m) => ({ id: m.id }));
}

export async function generateMetadata({ params }: PageProps<"/predict/[id]">): Promise<Metadata> {
  const { id } = await params;
  const match = dataset.matches.find((m) => m.id === id);
  const name = (teamId: string) => dataset.teams.find((t) => t.id === teamId)?.name ?? teamId;
  return { title: match ? `${name(match.team1Id)} vs ${name(match.team2Id)}` : "Predict" };
}

export default async function PredictMatchPage({ params }: PageProps<"/predict/[id]">) {
  const { id } = await params;
  const matches = matchesLite();
  const match = matches.find((m) => m.id === id);
  if (!match) notFound();
  if (isFinished(match)) redirect(`/matches/${id}`);
  return <PredictPage match={match} matches={matches} />;
}

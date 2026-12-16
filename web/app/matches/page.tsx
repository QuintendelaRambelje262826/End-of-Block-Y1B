import type { Metadata } from "next";
import { LocalTime } from "@/components/LocalTime";
import { PageIntro } from "@/components/PageIntro";
import { dataset } from "@/lib/data";
import { isFinished } from "@/lib/teams";

export const metadata: Metadata = { title: "Matches" };

export default function MatchesPage() {
  const name = (id: string) => dataset.teams.find((t) => t.id === id)?.name ?? id;
  const matches = [...dataset.matches].sort((a, b) => b.start.localeCompare(a.start));
  return (
    <>
      <PageIntro title="Matches">
        <p>DLNS matches in the data, newest first. Times are in your time zone.</p>
      </PageIntro>
      <section aria-labelledby="matches-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
        <h2 id="matches-h" className="text-title font-semibold">
          All matches
        </h2>
        <ul className="flex flex-col">
          {matches.map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3 last:border-b-0">
              <span className="flex flex-col">
                <span className="font-semibold">
                  {name(m.team1Id)} vs {name(m.team2Id)}
                </span>
                <span className="text-meta text-muted">
                  {m.shift}, {m.round}. <LocalTime iso={m.start} />.
                </span>
              </span>
              <span className="tabular-nums">
                {isFinished(m) && m.score ? `${m.score[0]}-${m.score[1]}, best of ${m.bestOf}` : `Upcoming, best of ${m.bestOf}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

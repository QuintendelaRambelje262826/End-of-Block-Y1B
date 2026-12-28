/** The pieces every win chance on the site is built from. Team 1 is left and blue, team 2 right and hatched orange. */
import type { ReactNode } from "react";
import { LOW_DATA_MAPS } from "@/lib/prediction";
import { plural } from "@/lib/format";
import type { Team } from "@/lib/schemas";

/** Both teams' percentages, left and right. `children` goes between them. */
export function PercentPair({ teams, percents, className, children }: { teams: readonly [Team, Team]; percents: readonly [number, number]; className: string; children?: ReactNode }) {
  const number = (i: 0 | 1) => (
    <span>
      <span className="sr-only">{teams[i].name} </span>
      {percents[i]}%
    </span>
  );
  return (
    <div className={`flex justify-between font-bold leading-none tabular-nums ${className}`}>
      {number(0)}
      {children}
      {number(1)}
    </div>
  );
}

/** Team 1's share against team 2's. With a label it is an image for screen readers, without one it is decoration. */
export function SplitBar({ left, height, label, children }: { left: number; height: "h-6" | "h-2.5"; label?: string; children?: ReactNode }) {
  return (
    <div role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={`relative flex gap-0.5 ${height}`}>
      <div className="rounded-l bg-team-1" style={{ flex: `${left} 0 0` }} />
      <div className="hatch rounded-r bg-team-2" style={{ flex: `${100 - left} 0 0` }} />
      {children}
    </div>
  );
}

/** The warning above a win chance that rests on few maps. */
export function LowDataNote({ team, maps }: { team: Team; maps: number }) {
  if (maps >= LOW_DATA_MAPS) return null;
  return (
    <p className="flex flex-wrap items-center gap-2">
      <span className="rounded bg-line px-2 py-0.5 text-meta font-semibold">Low data</span>
      <span className="text-muted">
        {team.name} have only {plural(maps, "DLNS map")}, so treat this as a rough guess.
      </span>
    </p>
  );
}

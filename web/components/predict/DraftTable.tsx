import type { Hero } from "@/lib/deadlock-api";
import { doneCount, type DraftStep } from "@/lib/draft";
import { biggestSwing } from "@/lib/prediction";
import { percentPair, pointsChange } from "@/lib/probability";
import type { Team } from "@/lib/schemas";

type Point = { step: number; pTeam1Map: number };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The swing chart and step strip as a table: the same data for screen readers and for reading closely. */
export function DraftTable({ curve, steps, team1, team2, heroesById, mapNumber }: { curve: Point[]; steps: DraftStep[]; team1: Team; team2: Team; heroesById: Map<number, Hero>; mapNumber: number }) {
  const done = doneCount(steps);
  const chance = new Map(curve.filter((c) => c.step <= done).map((c) => [c.step, percentPair(c.pTeam1Map)[0]]));
  const swing = biggestSwing(curve.filter((c) => c.step <= done));
  const start = chance.get(0);
  return (
    <details>
      <summary>Show the draft as a table</summary>
      <div className="thin-scroll mt-2 overflow-x-auto" role="region" aria-label="Draft table" tabIndex={0}>
        <table className="data-table min-w-[560px]">
          <caption className="sr-only">Map {mapNumber} draft, step by step</caption>
          <thead>
            <tr>
              <th scope="col" className="w-[10%] text-left">
                Step
              </th>
              <th scope="col" className="w-[12%] text-left">
                Team
              </th>
              <th scope="col" className="w-[12%] text-left">
                Action
              </th>
              <th scope="col" className="w-[24%] text-left">
                Hero
              </th>
              <th scope="col" className="w-[26%] text-right">
                {team1.name} map chance after
              </th>
              <th scope="col" className="w-[16%] text-right">
                Change
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className="text-left font-medium">
                Start
              </th>
              <td />
              <td />
              <td>Before the draft</td>
              <td className="text-right">{start !== undefined ? `${start}%` : ""}</td>
              <td />
            </tr>
            {steps.map((s) => {
              const after = chance.get(s.step);
              const before = chance.get(s.step - 1);
              const hero = s.heroId ? heroesById.get(s.heroId) : undefined;
              const change = after !== undefined && before !== undefined ? pointsChange(before, after) : "";
              return (
                <tr key={s.step}>
                  <th scope="row" className="text-left font-medium">
                    {s.step}
                  </th>
                  <td>{(s.team === 1 ? team1 : team2).code}</td>
                  <td>{cap(s.action)}</td>
                  <td>{hero ? hero.name : s.step === done + 1 ? "On the clock" : "To come"}</td>
                  <td className="text-right">{after !== undefined ? `${after}%` : ""}</td>
                  <td className="text-right">
                    {change}
                    {swing?.step === s.step ? ", biggest swing" : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

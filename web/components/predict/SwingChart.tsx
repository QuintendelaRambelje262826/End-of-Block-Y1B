import type { ReactNode } from "react";
import { HeroIcon } from "@/components/marks";
import type { Hero } from "@/lib/deadlock-api";
import { doneCount, type DraftStep } from "@/lib/draft";
import { possessive } from "@/lib/format";
import { biggestSwing } from "@/lib/prediction";
import { percentPair } from "@/lib/probability";
import type { Team } from "@/lib/schemas";

type Point = { step: number; pTeam1Map: number };

const LEFT = 60;
const WIDTH = 940;
const MID = 120;
const BAND = 72;

const pct = (p: number) => percentPair(p)[0];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function stepRange(from: number, to: number) {
  return from === to ? `Step ${from}` : `Steps ${from} to ${to}`;
}

/**
 * Team 1's map win chance after each draft step, as a step chart, with the strip of steps underneath and the
 * same data as a table elsewhere (build brief, 6.5). Drawn from data: station x positions follow the number of
 * steps, and the y band widens when the chance moves further than 10 points from even.
 */
export function SwingChart({ curve, steps, team1, team2, heroesById, mapNumber }: { curve: Point[]; steps: DraftStep[]; team1: Team; team2: Team; heroesById: Map<number, Hero>; mapNumber: number }) {
  const total = steps.length;
  const done = doneCount(steps);
  const points = curve.filter((c) => c.step <= done).sort((a, b) => a.step - b.step);
  const w = WIDTH / (total + 1);
  const x = (station: number) => LEFT + (station + 0.5) * w;
  const maxDev = Math.max(0.1, ...points.map((c) => Math.abs(c.pTeam1Map - 0.5)));
  // The plot reaches 1.5 bands either side of even: a 10-point band fits chances up to 64%, as in the design.
  const half = maxDev <= 0.14 ? 0.1 : maxDev <= 0.28 ? 0.2 : 0.3;
  const y = (p: number) => Math.min(228, Math.max(12, MID - ((p - 0.5) / half) * BAND));
  const boundary = LEFT + (done + 1) * w;
  const last = points[points.length - 1];
  const swing = biggestSwing(points);
  const swingStep = swing ? steps[swing.step - 1] : undefined;
  const swingHero = swingStep?.heroId ? heroesById.get(swingStep.heroId) : undefined;
  const nameOf = (side: 1 | 2) => (side === 1 ? team1 : team2).name;

  const path = points.map((c, i) => (i === 0 ? `M${x(c.step).toFixed(1)},${y(c.pTeam1Map).toFixed(1)}` : `H${x(c.step).toFixed(1)} V${y(c.pTeam1Map).toFixed(1)}`)).join(" ");

  let swingLabel: ReactNode = null;
  let swingWords = "";
  if (swing && swingStep && swingHero) {
    const point = points.find((c) => c.step === swing.step)!;
    const sx = x(swing.step);
    const sy = y(point.pTeam1Map);
    // Keep the label off the 50% line: below a point that sits high enough, otherwise on the far side.
    const above = sy < MID ? sy + 44 > MID - 4 && sy - 30 >= 16 : !(sy - 44 < MID + 4 && sy + 40 <= 236);
    const anchor = sx < 200 ? "start" : sx > 800 ? "end" : "middle";
    const tx = anchor === "start" ? sx - 8 : anchor === "end" ? sx + 8 : sx;
    const change = swing.change > 0 ? `+${swing.change}` : `${swing.change}`;
    swingLabel = (
      <g>
        <line x1={sx} x2={sx} y1={above ? sy - 8 : sy + 8} y2={above ? sy - 24 : sy + 24} stroke="#9aa4b2" strokeWidth="1" />
        <text x={tx} y={above ? sy - 30 : sy + 40} fontSize="13" fill="#e6edf3" textAnchor={anchor}>
          {nameOf(swingStep.team)} {swingStep.action} {swingHero.name}, {change}
        </text>
      </g>
    );
    swingWords = ` The biggest swing was step ${swing.step}, ${nameOf(swingStep.team)} ${swingStep.action === "ban" ? "banning" : "picking"} ${swingHero.name}, ${Math.abs(swing.change)} points ${swing.change > 0 ? "up" : "down"}.`;
  }

  const toCome = done < total ? stepRange(done + 1, total) : "";
  const first = points[0];
  const label =
    first && last
      ? `${possessive(team1.name)} chance to win map ${mapNumber} after each draft step: ` +
        (first.step === 0 ? `${pct(first.pTeam1Map)}% before the draft` : `${pct(first.pTeam1Map)}% after step ${first.step}`) +
        (last.step !== first.step ? `, ${pct(last.pTeam1Map)}% after step ${last.step}.` : ".") +
        swingWords +
        (toCome ? ` ${toCome} ${done + 1 === total ? "is" : "are"} still to come.` : "")
      : `No win chances for this draft yet.`;

  const lastY = last ? y(last.pTeam1Map) : MID;
  // The labels "... ahead" sit at the left edge. One moves to the 50% line when the first steps are drawn there.
  const firstYs = points.filter((c) => x(c.step) < 240).map((c) => y(c.pTeam1Map));
  const ahead1Y = firstYs.some((v) => v < 52) ? MID - 8 : 32;
  const ahead2Y = firstYs.some((v) => v > 188) ? MID + 20 : 216;

  return (
    <svg viewBox="0 0 1000 240" className="block h-auto w-full tabular-nums" role="img" aria-label={label}>
      <rect x={LEFT} y="12" width={Math.max(0, boundary - LEFT)} height="108" fill="#338ced" fillOpacity="0.08" />
      <rect x={LEFT} y="120" width={Math.max(0, boundary - LEFT)} height="108" fill="#e76624" fillOpacity="0.05" />
      {done < total ? <rect x={boundary} y="12" width={1000 - boundary} height="216" fill="#12161c" /> : null}
      <line x1={LEFT} x2="1000" y1={MID - BAND} y2={MID - BAND} stroke="#2a313c" strokeWidth="1" />
      <line x1={LEFT} x2="1000" y1={MID + BAND} y2={MID + BAND} stroke="#2a313c" strokeWidth="1" />
      <line x1={LEFT} x2="1000" y1={MID} y2={MID} stroke="#9aa4b2" strokeWidth="1.5" strokeDasharray="6 4" />
      <g fontSize="13" fill="#9aa4b2">
        <text x="52" y={MID - BAND + 4} textAnchor="end">
          {Math.round((0.5 + half) * 100)}%
        </text>
        <text x="52" y={MID + 4} textAnchor="end">
          50%
        </text>
        <text x="52" y={MID + BAND + 4} textAnchor="end">
          {Math.round((0.5 - half) * 100)}%
        </text>
        <text x="72" y={ahead1Y}>
          {team1.name} ahead
        </text>
        <text x="72" y={ahead2Y}>
          {team2.name} ahead
        </text>
        {toCome ? (
          <text x="992" y="216" textAnchor="end">
            {toCome} to come
          </text>
        ) : null}
        <text x="992" y="112" textAnchor="end">
          50% even
        </text>
      </g>
      {points.length > 1 ? <path d={path} fill="none" stroke="#338ced" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /> : null}
      {swingLabel}
      <g fill="#338ced" stroke="#161b22" strokeWidth="2">
        {points.slice(0, -1).map((c) => (
          <circle key={c.step} cx={x(c.step)} cy={y(c.pTeam1Map)} r="5" />
        ))}
      </g>
      {last ? (
        <>
          <circle cx={x(last.step)} cy={lastY} r="6" fill="#338ced" stroke="#161b22" strokeWidth="2" />
          <text x={x(last.step)} y={lastY - 14.6 < 14 ? lastY + 24 : lastY - 14.6} fontSize="13" fontWeight="600" fill="#e6edf3" textAnchor="middle">
            {pct(last.pTeam1Map)}%
          </text>
        </>
      ) : null}
    </svg>
  );
}

/** One slot per step under the chart: number, hero, ban or pick, team code, and "Now" at the current step. */
export function StepStrip({ curve, steps, team1, team2, heroesById }: { curve: Point[]; steps: DraftStep[]; team1: Team; team2: Team; heroesById: Map<number, Hero> }) {
  const done = doneCount(steps);
  const chanceAfter = new Map(curve.map((c) => [c.step, c.pTeam1Map]));
  const start = chanceAfter.get(0);
  const slot = "flex min-w-0 flex-col items-center gap-1 rounded-b px-0.5 pb-2.5 text-center text-meta leading-tight";
  return (
    <div role="list" aria-label="Draft order" className="grid pl-[6%]" style={{ gridTemplateColumns: `repeat(${steps.length + 1}, minmax(0, 1fr))` }}>
      <div role="listitem" aria-label={`Start: before the draft${start !== undefined ? `, ${team1.name} ${pct(start)}%` : ""}`} className={`${slot} text-muted`}>
        <span aria-hidden="true" className="mb-1.5 h-1 self-stretch" />
        <span className="font-bold">Start</span>
        <span className="size-9 flex-none" />
      </div>
      {steps.map((s) => {
        const team = s.team === 1 ? team1 : team2;
        const isDone = s.heroId !== undefined;
        const isNow = s.step === done + 1;
        const hero = s.heroId ? heroesById.get(s.heroId) : undefined;
        const after = chanceAfter.get(s.step);
        const aria =
          `Step ${s.step}: ${team.name} ${s.action}, ` +
          (isDone ? `${hero?.name ?? "unknown hero"}${after !== undefined ? `. ${team1.name} ${pct(after)}%` : ""}` : isNow ? "on the clock" : "to come");
        return (
          <div
            key={s.step}
            role="listitem"
            aria-label={aria}
            className={`${slot} ${isNow ? "bg-ink font-semibold text-ground" : isDone ? "" : "bg-inset text-faint"}`}
          >
            <span aria-hidden="true" className={`mb-1.5 h-1 self-stretch ${s.team === 1 ? "bg-team-1" : "hatch bg-team-2"} ${isDone || isNow ? "" : "opacity-45"}`} />
            <span className="font-bold">{s.step}</span>
            {isDone && hero ? (
              <HeroIcon hero={hero} size={36} banned={s.action === "ban"} />
            ) : (
              <span className={`flex size-9 flex-none items-center justify-center rounded ${isNow ? "font-bold shadow-[inset_0_0_0_2px_var(--color-ground)]" : "bg-raised"}`}>
                {isNow ? "Now" : ""}
              </span>
            )}
            <span>{cap(s.action)}</span>
            <span>{team.code}</span>
          </div>
        );
      })}
    </div>
  );
}

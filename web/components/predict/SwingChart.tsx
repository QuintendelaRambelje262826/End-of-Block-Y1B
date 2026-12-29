import { Fragment, type ReactNode } from "react";
import { Area, Chart, Dot, Line, Text } from "@/components/chart";
import { HeroIcon, teamFill } from "@/components/marks";
import type { Hero } from "@/lib/deadlock-api";
import { doneCount, type DraftStep } from "@/lib/draft";
import { capitalise, possessive } from "@/lib/format";
import { biggestSwing } from "@/lib/prediction";
import { percentPair } from "@/lib/probability";
import type { Team } from "@/lib/schemas";

type Point = { step: number; pTeam1Map: number };

const LEFT = 60;
const WIDTH = 940;
const MID = 120;
const BAND = 72;

const pct = (p: number) => percentPair(p)[0];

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

  let swingLabel: ReactNode = null;
  let swingWords = "";
  if (swing && swingStep && swingHero) {
    const point = points.find((c) => c.step === swing.step)!;
    const sx = x(swing.step);
    const sy = y(point.pTeam1Map);
    // Keep the label off the 50% line: below a point that sits high enough, otherwise on the far side.
    const above = sy < MID ? sy + 44 > MID - 4 && sy - 30 >= 16 : !(sy - 44 < MID + 4 && sy + 40 <= 236);
    const align = sx < 200 ? "start" : sx > 800 ? "end" : "middle";
    const tx = align === "start" ? sx - 8 : align === "end" ? sx + 8 : sx;
    const change = swing.change > 0 ? `+${swing.change}` : `${swing.change}`;
    swingLabel = (
      <>
        <Line x1={sx} x2={sx} y1={above ? sy - 8 : sy + 8} y2={above ? sy - 24 : sy + 24} className="bg-muted" />
        <Text x={tx} y={above ? sy - 35 : sy + 35} align={align} className="text-ink">
          {nameOf(swingStep.team)} {swingStep.action} {swingHero.name}, {change}
        </Text>
      </>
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
  const ahead1Y = firstYs.some((v) => v < 52) ? MID - 13 : 27;
  const ahead2Y = firstYs.some((v) => v > 188) ? MID + 15 : 211;

  return (
    <Chart width={1000} height={240} label={label}>
      <Area x={LEFT} y={12} width={Math.max(0, boundary - LEFT)} height={108} className="bg-team-1/8" />
      <Area x={LEFT} y={120} width={Math.max(0, boundary - LEFT)} height={108} className="bg-team-2/5" />
      {done < total ? <Area x={boundary} y={12} width={1000 - boundary} height={216} className="bg-inset" /> : null}
      <Line x1={LEFT} x2={1000} y1={MID - BAND} y2={MID - BAND} className="bg-line" />
      <Line x1={LEFT} x2={1000} y1={MID + BAND} y2={MID + BAND} className="bg-line" />
      <Line x1={LEFT} x2={1000} y1={MID} y2={MID} thickness={2} className="dashed-line" />
      <Text x={52} y={MID - BAND} align="end">
        {Math.round((0.5 + half) * 100)}%
      </Text>
      <Text x={52} y={MID} align="end">
        50%
      </Text>
      <Text x={52} y={MID + BAND} align="end">
        {Math.round((0.5 - half) * 100)}%
      </Text>
      <Text x={72} y={ahead1Y}>{team1.name} ahead</Text>
      <Text x={72} y={ahead2Y}>{team2.name} ahead</Text>
      {toCome ? (
        <Text x={992} y={211} align="end">
          {toCome} to come
        </Text>
      ) : null}
      <Text x={992} y={MID - 13} align="end">
        50% even
      </Text>
      {/* From every point to the right, then up or down to the next one. */}
      {points.slice(1).map((c, i) => {
        const [from, to] = [points[i], c].map((point) => ({ x: x(point.step), y: y(point.pTeam1Map) }));
        return (
          <Fragment key={c.step}>
            <Line x1={from.x} x2={to.x} y1={from.y} y2={from.y} thickness={2} className="bg-team-1" />
            <Line x1={to.x} x2={to.x} y1={from.y} y2={to.y} thickness={2} className="bg-team-1" />
          </Fragment>
        );
      })}
      {swingLabel}
      {points.slice(0, -1).map((c) => (
        <Dot key={c.step} x={x(c.step)} y={y(c.pTeam1Map)} size={12} className="bg-team-1" />
      ))}
      {last ? (
        <>
          <Dot x={x(last.step)} y={lastY} size={14} className="bg-team-1" />
          <Text x={x(last.step)} y={lastY < 29 ? lastY + 19 : lastY - 19} align="middle" className="font-semibold text-ink">
            {pct(last.pTeam1Map)}%
          </Text>
        </>
      ) : null}
    </Chart>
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
            <span aria-hidden="true" className={`mb-1.5 h-1 self-stretch ${teamFill(s.team)} ${isDone || isNow ? "" : "opacity-45"}`} />
            <span className="font-bold">{s.step}</span>
            {isDone && hero ? (
              <HeroIcon hero={hero} size={36} banned={s.action === "ban"} />
            ) : (
              <span className={`flex size-9 flex-none items-center justify-center rounded ${isNow ? "font-bold shadow-[inset_0_0_0_2px_var(--color-ground)]" : "bg-raised"}`}>
                {isNow ? "Now" : ""}
              </span>
            )}
            <span>{capitalise(s.action)}</span>
            <span>{team.code}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * How good the model is, against "team 1 always wins" (build brief, 6.11). Ranges are 95% Wilson intervals,
 * computed here from the counts, so the panel and the numbers can't disagree.
 */
import { Fragment } from "react";
import { Chart, Dot, Line, Text } from "@/components/chart";
import { bandLabel } from "@/lib/format";
import type { TrackRecord } from "@/lib/schemas";
import { toPercent } from "@/lib/probability";
import { rangesOverlap, wilson } from "@/lib/stats";

const pct = (x: number) => `${toPercent(x)}%`;
/** Observed shares and their ranges are facts, not win chances: 10 of 10 is 100%, so no 1 to 99% clamp. */
const share = (x: number) => Math.round(x * 100);

function floorTo(x: number, step: number) {
  return Math.floor(x / step + 1e-9) * step;
}
function ceilTo(x: number, step: number) {
  return Math.ceil(x / step - 1e-9) * step;
}

function AccuracyRow({ label, value, range, domain, strong }: { label: string; value: number; range: [number, number]; domain: [number, number]; strong: boolean }) {
  const pos = (x: number) => ((x - domain[0]) / (domain[1] - domain[0])) * 100;
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)_40px] items-center gap-2.5">
      <span className="text-meta">{label}</span>
      <span className={`relative h-4 rounded bg-raised ${strong ? "text-ink" : "text-muted"}`}>
        {/* The likely range: ticks at both ends joined by a line, like the bracket on the map bar. */}
        <span className="absolute top-[3px] bottom-[3px] border-x-2 border-current" style={{ left: `${pos(range[0])}%`, width: `${pos(range[1]) - pos(range[0])}%` }}>
          <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-current" />
        </span>
        <span className={`absolute top-0.5 size-3 rounded-full ${strong ? "bg-ink" : "bg-muted"}`} style={{ left: `calc(${pos(value)}% - 6px)` }} />
      </span>
      <span className="text-right font-semibold tabular-nums">{pct(value)}</span>
    </div>
  );
}

function CalibrationChart({ record }: { record: TrackRecord }) {
  // A bin without test maps has nothing to plot.
  const bins = record.calibration.filter((b) => b.maps > 0).map((b) => {
    const said = b.meanPredicted ?? (b.from + Math.min(b.to, 1)) / 2;
    return { ...b, said, observed: b.favouriteWon / b.maps, range: wilson(b.favouriteWon, b.maps) };
  });
  const xHi = Math.max(0.9, ceilTo(Math.max(...bins.map((b) => b.said)), 0.1));
  const yLo = Math.min(0.3, floorTo(Math.min(...bins.map((b) => b.range[0])), 0.1));
  const yHi = 0.9;
  const x = (v: number) => 44 + ((v - 0.5) / (xHi - 0.5)) * 260;
  const y = (v: number) => 200 - ((v - yLo) / (yHi - yLo)) * 157.7;
  const yTicks: number[] = [];
  for (let t = yLo; t <= yHi + 1e-9; t += 0.2) yTicks.push(Math.round(t * 100) / 100);
  const xTicks = xHi > 0.9 ? [0.5, 0.75, 1] : [0.5, 0.7, 0.9];
  const within = bins.filter((b) => b.range[0] <= b.said && b.said <= b.range[1]).length;
  const label =
    "Calibration: " +
    bins.map((b) => `predictions of ${bandLabel(b.from, b.to)} came true ${share(b.observed)} percent of the time`).join(", ") +
    (within === bins.length ? ". All within their likely ranges of the perfect line." : `. ${within} of ${bins.length} within their likely ranges of the perfect line.`);

  return (
    <Chart width={320} height={240} label={label} className="w-full max-w-[420px]">
      {yTicks.map((t) => (
        <Fragment key={t}>
          <Line x1={44} x2={304} y1={y(t)} y2={y(t)} className="bg-line" />
          <Text x={38} y={y(t)} align="end">
            {Math.round(t * 100)}%
          </Text>
        </Fragment>
      ))}
      <Line x1={x(0.5)} x2={x(xHi)} y1={y(0.5)} y2={y(Math.min(xHi, 1))} thickness={2} className="dashed-line" />
      {xTicks.map((t, i) => (
        <Text key={t} x={x(t)} y={217} align={i === xTicks.length - 1 ? "end" : "middle"}>
          {Math.round(t * 100)}%
        </Text>
      ))}
      <Text x={174} y={233} align="middle">
        What the model said
      </Text>
      {bins.map((b) => (
        <Line key={b.from} x1={x(b.said)} x2={x(b.said)} y1={y(b.range[1])} y2={y(b.range[0])} thickness={2} className="bg-ink" />
      ))}
      {bins.map((b) => (
        <Dot key={b.from} x={x(b.said)} y={y(b.observed)} size={2 + 2 * Math.min(12, 3 + 0.9 * Math.sqrt(b.maps))} className="bg-ink" />
      ))}
    </Chart>
  );
}

export function TrackRecordPanel({ record }: { record: TrackRecord }) {
  const accuracy = record.modelCorrect / record.testMaps;
  const baseline = record.baselineCorrect / record.testMaps;
  const accRange = wilson(record.modelCorrect, record.testMaps);
  const baseRange = wilson(record.baselineCorrect, record.testMaps);
  const domain: [number, number] = [
    Math.min(0.5, floorTo(Math.min(accRange[0], baseRange[0]), 0.05)),
    Math.max(0.8, ceilTo(Math.max(accRange[1], baseRange[1]), 0.05)),
  ];
  const overlap = rangesOverlap(accRange, baseRange);
  const verdict = overlap
    ? `Likely ranges ${pct(accRange[0])} to ${pct(accRange[1])} and ${pct(baseRange[0])} to ${pct(baseRange[1])} overlap, so the model is not clearly better than the baseline yet.`
    : accuracy > baseline
      ? `Likely ranges ${pct(accRange[0])} to ${pct(accRange[1])} and ${pct(baseRange[0])} to ${pct(baseRange[1])} do not overlap: the model beats always picking team 1.`
      : `Likely ranges ${pct(accRange[0])} to ${pct(accRange[1])} and ${pct(baseRange[0])} to ${pct(baseRange[1])} do not overlap: always picking team 1 is better than the model.`;

  return (
    <section id="track-record" aria-labelledby="track-h" className="section-x-sm flex scroll-mt-4 flex-col gap-3.5 rounded bg-surface py-6">
      <h2 id="track-h" className="text-title font-semibold">
        How sure is the model?
      </h2>
      {/* Two columns on wide screens: accuracy against the baseline, then calibration. */}
      <div className="grid items-start gap-x-12 gap-y-3.5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3.5">
          <p>
            Tested on {record.testMaps} maps it had not seen ({record.testPeriod}), it picked the winner {pct(accuracy)} of the time. Always picking team 1:{" "}
            {pct(baseline)}.
          </p>
          <div
            role="img"
            aria-label={`Accuracy: model ${toPercent(accuracy)} percent, likely range ${toPercent(accRange[0])} to ${toPercent(accRange[1])}. Always team 1: ${toPercent(baseline)} percent, range ${toPercent(baseRange[0])} to ${toPercent(baseRange[1])}.`}
            className="flex flex-col gap-2.5"
          >
            <AccuracyRow label="Model" value={accuracy} range={accRange} domain={domain} strong />
            <AccuracyRow label="Always team 1" value={baseline} range={baseRange} domain={domain} strong={false} />
            <div className="grid grid-cols-[96px_minmax(0,1fr)_40px] gap-2.5 text-meta text-muted">
              <span />
              <span className="flex justify-between">
                <span>{pct(domain[0])}</span>
                <span>{pct((domain[0] + domain[1]) / 2)}</span>
                <span>{pct(domain[1])}</span>
              </span>
              <span />
            </div>
          </div>
          <p className="text-muted">{verdict}</p>
          <p className="tabular-nums">
            Brier score (the average squared gap between the chance given and the result; lower is better): model {record.brier.model.toFixed(3)}, always{" "}
            {pct(baseline)}: {record.brier.baseline.toFixed(3)}, coin flip: {record.brier.coinFlip.toFixed(3)}.
          </p>
        </div>
        {/* Wide screens: the chart spans both rows on the right; its table sits under the accuracy block. */}
        <div className="flex min-w-0 flex-col gap-3.5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h3 className="mt-1 text-body font-semibold lg:mt-0">When it says 70%, does that happen 70% of the time?</h3>
          <CalibrationChart record={record} />
          <p className="flex items-center gap-2 text-meta text-muted">
            <span aria-hidden="true" className="dashed-line h-0.5 w-7 flex-none" />
            Dashed line: perfect calibration. Dots: what happened, sized by maps, with likely ranges.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Scrolls sideways on the narrowest screens (320px), so it takes keyboard focus (WCAG 2.1.1). */}
          <div className="thin-scroll overflow-x-auto" role="region" aria-label="Calibration table" tabIndex={0}>
            <table className="data-table min-w-[300px]">
              <caption className="sr-only">Calibration on the test maps</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-1/4 text-left">
                    We said
                  </th>
                  <th scope="col" className="w-[17%] text-right">
                    Maps
                  </th>
                  <th scope="col" className="w-[28%] text-right">
                    Favourite won
                  </th>
                  <th scope="col" className="w-[30%] text-right">
                    Likely range
                  </th>
                </tr>
              </thead>
              <tbody>
                {record.calibration.map((b) => {
                  const r = wilson(b.favouriteWon, b.maps);
                  return (
                    <tr key={b.from}>
                      <th scope="row" className="text-left font-medium">
                        {bandLabel(b.from, b.to)}
                      </th>
                      <td className="text-right">{b.maps}</td>
                      <td className="text-right">{b.maps > 0 ? `${share(b.favouriteWon / b.maps)}%` : "none"}</td>
                      <td className="text-right">{b.maps > 0 ? `${share(r[0])}-${share(r[1])}%` : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-meta text-muted">Ten maps at 70% means 5 to 9 wins is normal.</p>
        </div>
      </div>
    </section>
  );
}

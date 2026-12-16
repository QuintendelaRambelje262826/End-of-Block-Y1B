/**
 * How good the model is, against "team 1 always wins" (build brief, 6.11). Ranges are 95% Wilson intervals,
 * computed here from the counts, so the panel and the numbers can't disagree.
 */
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

function binLabel(from: number, to: number) {
  return to >= 1 ? `${Math.round(from * 100)}%+` : `${Math.round(from * 100)}-${Math.round(to * 100)}%`;
}

function binWords(from: number, to: number) {
  return to >= 1 ? `above ${Math.round(from * 100)} percent` : `${Math.round(from * 100)} to ${Math.round(to * 100)} percent`;
}

function AccuracyRow({ label, value, range, domain, strong }: { label: string; value: number; range: [number, number]; domain: [number, number]; strong: boolean }) {
  const pos = (x: number) => ((x - domain[0]) / (domain[1] - domain[0])) * 100;
  const tone = strong ? "230 237 243" : "154 164 178";
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)_40px] items-center gap-2.5">
      <span className="text-meta">{label}</span>
      <span className="relative h-4 rounded bg-raised">
        <span
          className="absolute top-[5px] h-1.5 rounded"
          style={{
            left: `${pos(range[0])}%`,
            width: `${pos(range[1]) - pos(range[0])}%`,
            background: `linear-gradient(90deg, rgb(${tone} / 0), rgb(${tone} / ${strong ? 0.45 : 0.5}) 25%, rgb(${tone} / ${strong ? 0.45 : 0.5}) 75%, rgb(${tone} / 0))`,
          }}
        />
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
    const observed = b.maps > 0 ? b.favouriteWon / b.maps : 0;
    return { ...b, said, observed, range: wilson(b.favouriteWon, b.maps) };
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
    bins.map((b) => `predictions of ${binWords(b.from, b.to)} came true ${share(b.observed)} percent of the time`).join(", ") +
    (within === bins.length ? ". All within their likely ranges of the perfect line." : `. ${within} of ${bins.length} within their likely ranges of the perfect line.`);

  return (
    <svg viewBox="0 0 320 240" className="block h-auto w-full max-w-[420px]" role="img" aria-label={label}>
      {yTicks.map((t) => (
        <line key={t} x1="44" x2="304" y1={y(t)} y2={y(t)} stroke="#2a313c" strokeWidth="1" />
      ))}
      <line x1={x(0.5)} x2={x(xHi)} y1={y(0.5)} y2={y(Math.min(xHi, 1))} stroke="#9aa4b2" strokeWidth="1.5" strokeDasharray="6 4" />
      {yTicks.map((t) => (
        <text key={t} x="38" y={y(t) + 4} fontSize="13" fill="#9aa4b2" textAnchor="end">
          {Math.round(t * 100)}%
        </text>
      ))}
      {xTicks.map((t, i) => (
        <text key={t} x={x(t)} y="222" fontSize="13" fill="#9aa4b2" textAnchor={i === xTicks.length - 1 ? "end" : "middle"}>
          {Math.round(t * 100)}%
        </text>
      ))}
      <text x="174" y="238" fontSize="13" fill="#9aa4b2" textAnchor="middle">
        What the model said
      </text>
      {bins.map((b) => (
        <line key={`w${b.from}`} x1={x(b.said)} x2={x(b.said)} y1={y(b.range[1])} y2={y(b.range[0])} stroke="#e6edf3" strokeWidth="1.5" />
      ))}
      {bins.map((b) => (
        <circle key={`d${b.from}`} cx={x(b.said)} cy={y(b.observed)} r={Math.min(12, 3 + 0.9 * Math.sqrt(b.maps))} fill="#e6edf3" stroke="#161b22" strokeWidth="2" />
      ))}
    </svg>
  );
}

export function TrackRecordPanel({ record, headingId = "track-h" }: { record: TrackRecord; headingId?: string }) {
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
    <section id="track-record" aria-labelledby={headingId} className="section-x-sm flex scroll-mt-4 flex-col gap-3.5 rounded bg-surface py-6">
      <h2 id={headingId} className="text-title font-semibold">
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
            <svg width="28" height="4" aria-hidden="true" className="flex-none">
              <line x1="0" x2="28" y1="2" y2="2" stroke="#9aa4b2" strokeWidth="1.5" strokeDasharray="6 4" />
            </svg>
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
                        {binLabel(b.from, b.to)}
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

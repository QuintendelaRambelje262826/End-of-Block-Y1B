import { Fragment, type ReactNode } from "react";
import { TeamBadge } from "@/components/marks";
import type { BestOf } from "@/lib/probability";
import { mapConfidenceLine, percentPair, replayCells, seriesHeadline, toPercent, underdogLine } from "@/lib/probability";
import { LOW_DATA_MAPS, TOO_LITTLE_MAPS, reasonsForLeader } from "@/lib/prediction";
import type { Prediction, Team } from "@/lib/schemas";
import type { PredictError, Status } from "./types";


function signed(n: number) {
  const r = Math.round(n);
  return r > 0 ? `+${r}` : `${r}`;
}

function ReplayStrip({ cells, team1, team2 }: { cells: number; team1: Team; team2: Team }) {
  const groups = [0, 1, 2, 3].map((g) => [0, 1, 2, 3, 4].map((i) => g * 5 + i < cells));
  return (
    <div
      role="img"
      aria-label={`If this series were played 20 times, ${team1.name} would win about ${cells} and ${team2.name} about ${20 - cells}`}
      className="flex flex-wrap gap-2"
    >
      {groups.map((group, g) => (
        <span key={g} className="flex gap-[3px]">
          {group.map((isTeam1, i) => (
            <span key={i} className={`size-3 rounded sm:size-4 ${isTeam1 ? "bg-team-1" : "hatch bg-team-2"}`} />
          ))}
        </span>
      ))}
    </div>
  );
}

/** Team 1's share in blue, team 2's hatched orange; with a label it is an image for screen readers. */
export function SplitBar({ left, height, label, children }: { left: number; height: "h-6" | "h-2.5"; label?: string; children?: ReactNode }) {
  return (
    <div role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={`relative flex gap-0.5 ${height}`}>
      <div className="rounded-l bg-team-1" style={{ flex: `${left} 0 0` }} />
      <div className="hatch rounded-r bg-team-2" style={{ flex: `${100 - left} 0 0` }} />
      {children}
    </div>
  );
}

/** What the card says when it has no win chance; also announced by the page's live region. */
export const OFFLINE_TEXT: Record<PredictError, { title: string; body: string }> = {
  not_covered: {
    title: "No win chance for this draft",
    body: "Win chances are only available for the draft as recorded, step by step. Undo or reset the draft to see them again. Scoring any draft needs the live model, which is not connected yet.",
  },
  no_pair: {
    title: "No win chance for these two teams yet",
    body: "Without the live model, win chances only exist for DLNS matches as they happened. A what-if between any two teams needs the live model, which is not connected yet.",
  },
  unavailable: { title: "The model is not answering", body: "The team stats below still apply. Try again in a minute." },
  network: { title: "Connection lost", body: "Check your connection and try again." },
};

function OfflinePanel(props: { error: PredictError | null; onRetry: () => void; onUndo: () => void; onReset: () => void; canUndo: boolean; canReset: boolean }) {
  const text = OFFLINE_TEXT[props.error ?? "unavailable"];
  // These buttons disappear once the win chance is back, so focus moves to the card's heading instead of <body>.
  const thenFocusCard = (action: () => void) => () => {
    action();
    document.getElementById("pred-h")?.focus();
  };
  return (
    <div className="flex flex-col gap-3 rounded bg-raised p-4">
      <p className="text-title font-semibold">{text.title}</p>
      <p>{text.body}</p>
      <div className="flex flex-wrap gap-2">
        {props.error === "unavailable" || props.error === "network" ? (
          <button type="button" onClick={thenFocusCard(props.onRetry)} className="min-h-11 rounded bg-ink px-4 font-semibold text-ground">
            Try again
          </button>
        ) : null}
        {props.canUndo ? (
          <button type="button" onClick={thenFocusCard(props.onUndo)} className="min-h-11 rounded bg-line px-4 text-ink hover:bg-field-border">
            Undo last step
          </button>
        ) : null}
        {props.canReset ? (
          <button type="button" onClick={thenFocusCard(props.onReset)} className="min-h-11 rounded bg-line px-4 text-ink hover:bg-field-border">
            Reset draft
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Who wins the series, by how much and why (build brief, 6.3). */
export function WinChanceCard(props: {
  team1: Team;
  team2: Team;
  view: Prediction | null;
  seriesP: number | null;
  beforeSeriesP: number | null;
  bestOf: BestOf;
  mapNumber: number;
  status: Status;
  error: PredictError | null;
  upset: { band: string; underdogWins: number; maps: number } | null;
  onRetry: () => void;
  onUndo: () => void;
  onReset: () => void;
  canUndo: boolean;
  canReset: boolean;
}) {
  const { team1, team2, view, seriesP, mapNumber } = props;

  let body: ReactNode;
  if (props.status === "error" || !view || seriesP === null || props.beforeSeriesP === null) {
    body = <OfflinePanel {...props} />;
  } else {
    const counts = view.dataCounts;
    const fewest = counts.team1Maps <= counts.team2Maps ? { team: team1, maps: counts.team1Maps } : { team: team2, maps: counts.team2Maps };
    if (fewest.maps < TOO_LITTLE_MAPS) {
      body = (
        <p className="rounded bg-raised p-4 text-title font-semibold">
          Not enough data to call: {fewest.team.name} have played {fewest.maps} DLNS {fewest.maps === 1 ? "map" : "maps"}.
        </p>
      );
    } else {
      const [s1, s2] = percentPair(seriesP);
      const [m1, m2] = percentPair(view.pTeam1Map);
      const [b1] = percentPair(view.beforeDraft.pTeam1Map);
      const [bs1] = percentPair(props.beforeSeriesP);
      const seriesFav = s1 >= s2 ? { team: team1, pct: s1 } : { team: team2, pct: s2 };
      const seriesDog = s1 >= s2 ? { team: team2, pct: s2 } : { team: team1, pct: s1 };
      const mapLeader = m1 >= m2 ? 1 : 2;
      const mapFav = mapLeader === 1 ? { team: team1, pct: m1 } : { team: team2, pct: m2 };
      const range = view.rangeTeam1Map;
      const favRange = range ? (mapLeader === 1 ? range : ([1 - range[1], 1 - range[0]] as const)) : undefined;
      const reasons = reasonsForLeader(view, mapLeader);
      const cells = replayCells(s1);

      body = (
        <div className={`flex flex-col gap-5 ${props.status === "loading" ? "opacity-60" : ""}`}>
          {fewest.maps < LOW_DATA_MAPS ? (
            <p className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-line px-2 py-0.5 text-meta font-semibold">Low data</span>
              <span className="text-muted">
                {fewest.team.name} have only {fewest.maps} DLNS maps, so treat this as a rough guess.
              </span>
            </p>
          ) : null}
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-series font-bold leading-none tabular-nums">
              <span className="sr-only">{team1.name} </span>
              {s1}%
            </span>
            <span className="hidden text-center text-muted sm:block">chance to win the series, best of {props.bestOf}</span>
            <span className="text-series font-bold leading-none tabular-nums">
              <span className="sr-only">{team2.name} </span>
              {s2}%
            </span>
          </div>
          <SplitBar left={s1} height="h-6" label={`Series win chance: ${team1.name} ${s1} percent, ${team2.name} ${s2} percent`} />
          <p className="-mt-3 text-center text-meta text-muted sm:hidden">chance to win the series, best of {props.bestOf}</p>
          <p className="text-title font-semibold">{seriesHeadline(seriesFav.team.name, seriesFav.pct)}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="text-meta text-muted">If this series were played 20 times</span>
            <ReplayStrip cells={cells} team1={team1} team2={team2} />
            <span className="text-meta text-muted">
              {cells} {team1.name}, {20 - cells} {team2.name}
            </span>
          </div>
          {s1 !== 50 ? (
            <p>
              {underdogLine(seriesDog.team.name, seriesDog.pct)}
              {props.upset ? (
                <>
                  {` On maps like this one, where the favourite had ${props.upset.band}, underdogs won `}
                  <a href="#track-record">
                    {props.upset.underdogWins} of {props.upset.maps} {props.upset.maps === 1 ? "test map" : "test maps"}
                  </a>
                  .
                </>
              ) : null}
            </p>
          ) : null}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-4">
            <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
              <h3 className="text-body font-semibold">Map {mapNumber} win chance</h3>
              <div className="flex justify-between pb-1.5 text-number font-bold leading-none tabular-nums">
                <span>
                  <span className="sr-only">{team1.name} </span>
                  {m1}%
                </span>
                <span>
                  <span className="sr-only">{team2.name} </span>
                  {m2}%
                </span>
              </div>
              <SplitBar left={m1} height="h-2.5">
                {range ? (
                  <div
                    className="absolute -top-2 bottom-0 border-x-2 border-t-2 border-ink"
                    style={{ left: `${range[0] * 100}%`, width: `${(range[1] - range[0]) * 100}%` }}
                  />
                ) : null}
              </SplitBar>
              <p className="text-muted">
                {mapConfidenceLine(mapFav.team.name, mapFav.pct)}
                {favRange ? ` Likely range ${toPercent(favRange[0])}% to ${toPercent(favRange[1])}%.` : ""}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
              <h3 className="text-body font-semibold">{m1 === 50 ? `What decides map ${mapNumber}` : `Why ${mapFav.team.name} lead map ${mapNumber}`}</h3>
              {reasons.length > 0 ? (
                <div className="grid grid-cols-[minmax(0,1fr)_96px_32px] items-center gap-x-2.5 gap-y-2">
                  {reasons.map((r) => {
                    const towardLeader = r.points > 0;
                    const side = towardLeader === (mapLeader === 1) ? "bg-team-1" : "hatch bg-team-2";
                    return (
                      <Fragment key={r.label}>
                        <span>{r.label}</span>
                        <span className="flex h-2 rounded bg-line" aria-hidden="true">
                          <span className={`rounded ${side}`} style={{ width: `${Math.min(100, Math.abs(r.points) * 10)}%` }} />
                        </span>
                        <span className="text-right font-semibold tabular-nums">{signed(r.points)}</span>
                      </Fragment>
                    );
                  })}
                </div>
              ) : (
                <p className="text-muted">The model gave no reasons for this one.</p>
              )}
              <p className="text-meta text-muted">Percentage points for {mapFav.team.name}, added to an even 50%.</p>
            </div>
            <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
              <h3 className="text-body font-semibold">What it is based on</h3>
              <p>
                {counts.team1Maps} DLNS maps for {team1.name}, {counts.team2Maps} for {team2.name}, {counts.meetings}{" "}
                {counts.meetings === 1 ? "meeting" : "meetings"}.
              </p>
              <p className="text-muted">
                Before the draft: {team1.name} {b1}% for the map, {bs1}% for the series.
              </p>
            </div>
          </div>
        </div>
      );
    }
  }

  return (
    <section aria-labelledby="pred-h" aria-busy={props.status === "loading"} className="section-x flex flex-col gap-5 rounded bg-surface py-6">
      <h2 id="pred-h" tabIndex={-1} className="text-title font-semibold">
        Who wins the series
      </h2>
      <div className="grid grid-cols-2 items-center gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <TeamBadge code={team1.code} side={1} />
          <div className="flex flex-col leading-tight">
            <span className="text-meta text-muted">Team 1</span>
            <span className="text-title font-semibold">{team1.name}</span>
          </div>
        </div>
        <div className="flex min-w-0 items-center justify-end gap-3 text-right">
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="text-meta text-muted">Team 2</span>
            <span className="text-title font-semibold">{team2.name}</span>
          </div>
          <TeamBadge code={team2.code} side={2} />
        </div>
      </div>
      {body}
    </section>
  );
}

import { Fragment } from "react";
import { LowDataNote, PercentPair, SplitBar } from "@/components/chance";
import { TeamBadge, teamFill } from "@/components/marks";
import { plural } from "@/lib/format";
import { fewestMaps, reasonsForLeader, tooLittleData } from "@/lib/prediction";
import type { BestOf } from "@/lib/probability";
import { mapConfidenceLine, percentPair, replayCells, seriesHeadline, underdogLine } from "@/lib/probability";
import type { Prediction, Team } from "@/lib/schemas";
import type { Status } from "./types";

type Props = {
  team1: Team;
  team2: Team;
  /** The answer as shown: team 1 is on the left. */
  view: Prediction;
  /** False while the answer is still about the teams that were chosen before. */
  isForTheseTeams: boolean;
  seriesP: number;
  beforeSeriesP: number;
  bestOf: BestOf;
  mapNumber: number;
  status: Status;
  /** How often underdogs won test maps with a chance like this one. */
  upset: { band: string; underdogWins: number; maps: number } | null;
  onRetry: () => void;
};

/** Twenty cells, one per replay of the series, filled with each team's share. */
function ReplayStrip({ cells, team1, team2 }: { cells: number; team1: Team; team2: Team }) {
  return (
    <div
      role="img"
      aria-label={`If this series were played 20 times, ${team1.name} would win about ${cells} and ${team2.name} about ${20 - cells}`}
      className="flex flex-wrap gap-2"
    >
      {[0, 5, 10, 15].map((start) => (
        <span key={start} className="flex gap-[3px]">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={`size-3 rounded sm:size-4 ${teamFill(start + i < cells ? 1 : 2)}`} />
          ))}
        </span>
      ))}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  // The button disappears once the win chance is back, so focus moves to the card's heading instead of <body>.
  function retry() {
    onRetry();
    document.getElementById("pred-h")?.focus();
  }
  return (
    <div className="flex flex-col items-start gap-3 rounded bg-raised p-4">
      <p className="text-title font-semibold">The win chance could not be loaded</p>
      <p>Check your connection and try again. The draft and the team stats below still work.</p>
      <button type="button" onClick={retry} className="min-h-11 rounded bg-ink px-4 font-semibold text-ground">
        Try again
      </button>
    </div>
  );
}

function MapChance({ team1, team2, view, mapNumber }: Pick<Props, "team1" | "team2" | "view" | "mapNumber">) {
  const [m1, m2] = percentPair(view.pTeam1Map);
  const [low, high] = view.rangeTeam1Map;
  // The sentence gives the range from the favourite's side, like the chance in it.
  const favourite = m1 >= m2 ? { name: team1.name, percent: m1, i: 0 } : { name: team2.name, percent: m2, i: 1 };
  const [from, to] = [low, high].map((p) => percentPair(p)[favourite.i]).sort((a, b) => a - b);
  return (
    <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
      <h3 className="text-body font-semibold">Map {mapNumber} win chance</h3>
      <PercentPair teams={[team1, team2]} percents={[m1, m2]} className="pb-1.5 text-number" />
      <SplitBar left={m1} height="h-2.5">
        <div className="absolute -top-2 bottom-0 border-x-2 border-t-2 border-ink" style={{ left: `${low * 100}%`, width: `${(high - low) * 100}%` }} />
      </SplitBar>
      <p className="text-muted">
        {mapConfidenceLine(favourite.name, favourite.percent)}
        {from < to ? ` Likely range for ${favourite.name}: ${from}% to ${to}%.` : ""}
      </p>
    </div>
  );
}

function Reasons({ team1, team2, view, mapNumber }: Pick<Props, "team1" | "team2" | "view" | "mapNumber">) {
  const [m1, m2] = percentPair(view.pTeam1Map);
  const leader = m1 >= m2 ? 1 : 2;
  const leaderName = (leader === 1 ? team1 : team2).name;
  const reasons = reasonsForLeader(view, leader);
  return (
    <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
      <h3 className="text-body font-semibold">{m1 === m2 ? `What decides map ${mapNumber}` : `Why ${leaderName} lead map ${mapNumber}`}</h3>
      {reasons.length === 0 ? <p className="text-muted">Nothing sets these two teams apart.</p> : null}
      <div className="grid grid-cols-[minmax(0,1fr)_96px_32px] items-center gap-x-2.5 gap-y-2">
        {reasons.map(({ label, points }) => {
          const helpsTeam1 = points > 0 === (leader === 1);
          return (
            <Fragment key={label}>
              <span>{label}</span>
              {/* A full bar is 50 points: all the way from an even map to a certain win. */}
              <span className="flex h-2 rounded bg-line" aria-hidden="true">
                <span className={`rounded ${teamFill(helpsTeam1 ? 1 : 2)}`} style={{ width: `${Math.abs(points) * 2}%` }} />
              </span>
              <span className="text-right font-semibold tabular-nums">{points > 0 ? `+${points}` : points}</span>
            </Fragment>
          );
        })}
      </div>
      <p className="text-meta text-muted">Percentage points for {leaderName}, added to an even 50%.</p>
    </div>
  );
}

function Basis({ team1, team2, view, beforeSeriesP }: Pick<Props, "team1" | "team2" | "view" | "beforeSeriesP">) {
  const { team1Maps, team2Maps, meetings } = view.dataCounts;
  return (
    <div className="flex flex-col gap-2.5 rounded bg-raised p-4">
      <h3 className="text-body font-semibold">What it is based on</h3>
      <p>
        The model has seen {plural(team1Maps, "DLNS map")} of {team1.name}, {team2Maps} of {team2.name} and {plural(meetings, "meeting")}, over all seasons.
      </p>
      <p className="text-muted">
        Before the draft: {team1.name} {percentPair(view.beforeDraft.pTeam1Map)[0]}% for the map, {percentPair(beforeSeriesP)[0]}% for the series.
      </p>
    </div>
  );
}

function Chances(props: Props) {
  const { team1, team2, view, bestOf, upset } = props;
  const fewest = fewestMaps(view);
  const fewestTeam = fewest.side === 1 ? team1 : team2;
  if (tooLittleData(view)) {
    return (
      <p className="rounded bg-raised p-4 text-title font-semibold">
        Not enough data to call: {fewestTeam.name} have played {plural(fewest.maps, "DLNS map")}.
      </p>
    );
  }

  const [s1, s2] = percentPair(props.seriesP);
  const [favourite, underdog] = s1 >= s2 ? [team1, team2] : [team2, team1];
  const cells = replayCells(s1);
  return (
    <div className={`flex flex-col gap-5 ${props.status === "loading" ? "opacity-60" : ""}`}>
      <LowDataNote team={fewestTeam} maps={fewest.maps} />
      <PercentPair teams={[team1, team2]} percents={[s1, s2]} className="items-baseline gap-4 text-series">
        <span className="hidden text-center text-body leading-normal font-normal text-muted sm:block">chance to win the series, best of {bestOf}</span>
      </PercentPair>
      <SplitBar left={s1} height="h-6" label={`Series win chance: ${team1.name} ${s1} percent, ${team2.name} ${s2} percent`} />
      <p className="-mt-3 text-center text-meta text-muted sm:hidden">chance to win the series, best of {bestOf}</p>
      <p className="text-title font-semibold">{seriesHeadline(favourite.name, Math.max(s1, s2))}</p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="text-meta text-muted">If this series were played 20 times</span>
        <ReplayStrip cells={cells} team1={team1} team2={team2} />
        <span className="text-meta text-muted">
          {cells} {team1.name}, {20 - cells} {team2.name}
        </span>
      </div>
      {s1 !== s2 ? (
        <p>
          {underdogLine(underdog.name, Math.min(s1, s2))}
          {upset ? (
            <>
              {` On maps like this one, where the favourite had ${upset.band}, underdogs won `}
              <a href="#track-record">
                {upset.underdogWins} of {plural(upset.maps, "test map")}
              </a>
              .
            </>
          ) : null}
        </p>
      ) : null}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-4">
        <MapChance {...props} />
        <Reasons {...props} />
        <Basis {...props} />
      </div>
    </div>
  );
}

/** Who wins the series, by how much and why. */
export function WinChanceCard(props: Props) {
  const { team1, team2, status } = props;
  return (
    <section aria-labelledby="pred-h" aria-busy={status === "loading"} className="section-x flex flex-col gap-5 rounded bg-surface py-6">
      <h2 id="pred-h" tabIndex={-1} className="text-title font-semibold">
        Who wins the series
      </h2>
      <div className="grid grid-cols-2 items-center gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <TeamBadge code={team1.code} side={1} />
          <div className="flex min-w-0 flex-col leading-tight">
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
      {status === "error" ? (
        <LoadError onRetry={props.onRetry} />
      ) : props.isForTheseTeams ? (
        <Chances {...props} />
      ) : (
        <p className="text-muted">Calculating the win chance for these two teams.</p>
      )}
    </section>
  );
}

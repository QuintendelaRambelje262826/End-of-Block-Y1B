"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { applyHero, currentStep, doneCount, draftState, emptyDraft, formatOf, swapSides, undoLast, type DraftStep } from "@/lib/draft";
import { mirrorPrediction, seriesChanceOf, sharedSteps, tooLittleData } from "@/lib/prediction";
import { percentPair, type BestOf } from "@/lib/probability";
import type { Prediction, PredictRequest, TrackRecord } from "@/lib/schemas";
import { possessive } from "@/lib/format";
import { findOpenMatch, headToHead, resolveOpenMatch } from "@/lib/teams";
import { DraftBoard } from "./DraftBoard";
import { DraftTable } from "./DraftTable";
import { HeroPool } from "./HeroPool";
import { MatchSection } from "./MatchSection";
import { Suggestions } from "./Suggestions";
import { StepStrip, SwingChart } from "./SwingChart";
import { ComfortHeroes, Rosters, TeamComparison } from "./TeamPanels";
import type { Pair, PredictData, Status } from "./types";
import { WinChanceCard } from "./WinChanceCard";

/** For "On maps like this one, where the favourite had 60 to 70%, underdogs won 12 of 38 test maps." */
function upsetFacts(record: TrackRecord, pTeam1Map: number): { band: string; underdogWins: number; maps: number } | null {
  const fav = Math.max(pTeam1Map, 1 - pTeam1Map);
  const bin = record.calibration.find((b) => fav >= b.from && (fav < b.to || b.to >= 1));
  if (!bin || bin.maps === 0) return null;
  const band = bin.to >= 1 ? `${Math.round(bin.from * 100)}% or more` : `${Math.round(bin.from * 100)} to ${Math.round(bin.to * 100)}%`;
  return { band, underdogWins: bin.maps - bin.favouriteWon, maps: bin.maps };
}

/** The hero the pool opens on: the first suggestion for the team on the clock. */
function firstSuggestion(prediction: Prediction): number | null {
  return prediction.suggestions.find((s) => s.when === "now")?.items[0]?.heroId ?? null;
}

function sameSteps(a: DraftStep[], b: DraftStep[]) {
  return a.length === b.length && a.every((s, i) => s.heroId === b[i].heroId && s.team === b[i].team && s.action === b[i].action);
}

/**
 * The Predict page's state: the two teams, the format, the draft and the latest prediction. Team 1 and team 2
 * stay as the model knows them (`pair.a`, `pair.b`); swapping only changes which side they are shown on, so the
 * numbers mirror exactly and no new request is needed.
 */
export function PredictView({ data, trackRecordSlot }: { data: PredictData; trackRecordSlot: ReactNode }) {
  const heroesById = useMemo(() => new Map(data.heroes.map((h) => [h.id, h])), [data.heroes]);
  const teamsById = useMemo(() => new Map(data.teams.map((t) => [t.id, t])), [data.teams]);

  const [pair, setPair] = useState<Pair>(data.initial.pair);
  const [steps, setSteps] = useState<DraftStep[]>(data.initial.steps);
  const [baseSteps, setBaseSteps] = useState<DraftStep[]>(data.initial.steps);
  const [bestOf, setBestOf] = useState<BestOf>(data.initial.bestOf);
  // The latest answer with the question it belongs to, so the chart never shows an answer to another question.
  const [answer, setAnswer] = useState({ prediction: data.initial.prediction, pair: data.initial.pair, steps: data.initial.steps });
  const [status, setStatus] = useState<Status>("ready");
  const [selectedHeroId, setSelectedHeroId] = useState<number | null>(() => firstSuggestion(data.initial.prediction));
  const [announcement, setAnnouncement] = useState("");
  // The match the page was opened for; dropped once the viewer picks other teams.
  const [pinnedId, setPinnedId] = useState<string | undefined>(data.initial.matchId);
  const inFlight = useRef<AbortController | null>(null);

  const open = resolveOpenMatch(data.matches, pair, pinnedId);
  const match = open?.match;
  const mapNumber = match?.currentMap?.mapNumber ?? 1;

  const requestPrediction = useCallback(
    async (nextPair: Pair, nextSteps: DraftStep[]) => {
      // Only the newest question counts: an older request is stopped, and its answer ignored.
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;
      setStatus("loading");
      const found = resolveOpenMatch(data.matches, nextPair, pinnedId)?.match;
      const body: PredictRequest = {
        matchId: found?.id,
        team1Id: nextPair.a,
        team2Id: nextPair.b,
        bestOf: found?.bestOf ?? 3,
        mapNumber: found?.currentMap?.mapNumber ?? 1,
        draft: { format: formatOf(nextSteps), steps: nextSteps },
      };
      try {
        const res = await fetch("/api/predict", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`The site answered ${res.status}`);
        // The route handler has already checked the answer.
        const prediction = (await res.json()) as Prediction;
        if (controller.signal.aborted) return;
        setAnswer({ prediction, pair: nextPair, steps: nextSteps });
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    },
    [data.matches, pinnedId],
  );

  // What the page shows: the model's view, mirrored when the teams are swapped.
  const flipped = pair.flipped;
  const team1 = teamsById.get(flipped ? pair.b : pair.a)!;
  const team2 = teamsById.get(flipped ? pair.a : pair.b)!;
  const view = flipped ? mirrorPrediction(answer.prediction) : answer.prediction;
  const viewSteps = flipped ? swapSides(steps) : steps;
  // The score in the order of pair.a and pair.b, whichever way round the match lists the teams.
  const listed = match?.score ?? ([0, 0] as const);
  const score = open?.flipped ? ([listed[1], listed[0]] as const) : listed;
  const viewScore = (flipped ? [score[1], score[0]] : [score[0], score[1]]) as [number, number];
  // The real score only counts in the real format; another format is a what-if that starts at 0 to 0.
  const formatScore = match && match.bestOf === bestOf ? viewScore : ([0, 0] as const);
  const seriesP = seriesChanceOf(view, bestOf, formatScore);
  const beforeSeriesP = seriesChanceOf({ ...view, pTeam1Map: view.beforeDraft.pTeam1Map }, bestOf, formatScore);
  const tooLittle = tooLittleData(view);
  // The chart shows what the last answer said about these two teams, up to the steps both drafts share.
  const samePair = answer.pair.a === pair.a && answer.pair.b === pair.b;
  const shared = samePair ? sharedSteps(answer.steps, steps) : -1;
  const curve = tooLittle ? [] : view.draftCurve.filter((c) => c.step <= shared);
  const done = doneCount(viewSteps);
  const bans = viewSteps.filter((s) => s.action === "ban").length / 2;
  const h2h = headToHead(data.matches, team1.id, team2.id);
  const [m1, m2] = percentPair(view.pTeam1Map);
  const [s1, s2] = percentPair(seriesP);
  // One live region, always mounted: it announces every new win chance, and also when there is none.
  const liveSummary = {
    loading: "",
    error: "The win chance could not be loaded.",
    ready: tooLittle
      ? "Not enough data to call this match."
      : `${team1.name} ${s1}%, ${team2.name} ${s2}% to win the series. Map ${mapNumber}: ${m1}% to ${m2}%.`,
  }[status];

  function draftHero(heroId: number) {
    const current = currentStep(steps);
    const result = applyHero(steps, heroId);
    if (!current || !result.ok) return;
    setSteps(result.steps);
    const team = teamsById.get(current.team === 1 ? pair.a : pair.b)!;
    setAnnouncement(`${team.name} ${current.action === "ban" ? "banned" : "picked"} ${heroesById.get(heroId)?.name ?? "a hero"}, step ${current.step}.`);
    void requestPrediction(pair, result.steps);
  }

  function undo() {
    const last = [...steps].reverse().find((s) => s.heroId !== undefined);
    if (!last) return;
    const next = undoLast(steps);
    setSteps(next);
    setAnnouncement(`Step ${last.step} undone.`);
    void requestPrediction(pair, next);
  }

  function reset() {
    setSteps(baseSteps);
    setAnnouncement("Draft reset to the recorded state.");
    void requestPrediction(pair, baseSteps);
  }

  function swap() {
    setPair((p) => ({ ...p, flipped: !p.flipped }));
    setAnnouncement("Teams swapped.");
  }

  function chooseTeam(slot: 1 | 2, teamId: string) {
    const d1 = slot === 1 ? teamId : team1.id;
    const d2 = slot === 2 ? teamId : team2.id;
    if (d1 === d2) return;
    if ((d1 === pair.a && d2 === pair.b) || (d1 === pair.b && d2 === pair.a)) {
      // The same two teams, the other way round: keep the draft.
      setPair((p) => ({ ...p, flipped: d1 !== p.a }));
      return;
    }
    const found = findOpenMatch(data.matches, d1, d2);
    setPinnedId(undefined);
    const nextPair: Pair = found ? { a: found.match.team1Id, b: found.match.team2Id, flipped: found.flipped } : { a: d1, b: d2, flipped: false };
    const nextSteps = found?.match.currentMap?.steps ?? emptyDraft("3-ban");
    setPair(nextPair);
    setSteps(nextSteps);
    setBaseSteps(nextSteps);
    if (found) setBestOf(found.match.bestOf);
    setSelectedHeroId(null);
    void requestPrediction(nextPair, nextSteps);
  }

  const canUndo = doneCount(steps) > 0;
  const canReset = !sameSteps(steps, baseSteps);
  const stats1 = data.teamStats[team1.id];
  const stats2 = data.teamStats[team2.id];

  return (
    <>
      <MatchSection
        team1={team1}
        team2={team2}
        teams={data.teams}
        match={match}
        score={viewScore}
        mapNumber={mapNumber}
        draftState={draftState(steps)}
        bestOf={bestOf}
        onBestOf={setBestOf}
        onTeam={chooseTeam}
        onSwap={swap}
      />

      <p className="sr-only" aria-live="polite">
        {liveSummary}
      </p>

      <WinChanceCard
        team1={team1}
        team2={team2}
        view={view}
        seriesP={seriesP}
        beforeSeriesP={beforeSeriesP}
        bestOf={bestOf}
        mapNumber={mapNumber}
        status={status}
        upset={upsetFacts(data.trackRecord, view.pTeam1Map)}
        onRetry={() => void requestPrediction(pair, steps)}
      />

      <section aria-labelledby="draft-h" className="section-x flex flex-col gap-7 rounded bg-surface py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="draft-h" className="text-title font-semibold">
            Map {mapNumber} draft
          </h2>
          <p className="text-muted">
            {bans} bans per team, {viewSteps.length} steps.{" "}
            {done === 0 ? "No steps done yet." : done === viewSteps.length ? `All ${done} steps are done.` : done === 1 ? "Step 1 is done." : `Steps 1 to ${done} are done.`}
          </p>
        </div>

        <DraftBoard steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} onUndo={undo} onReset={reset} canUndo={canUndo} canReset={canReset} />

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h3 className="text-body font-semibold">How the draft moved the win chance</h3>
            <p className="text-muted">{`${possessive(team1.name)} chance to win map ${mapNumber} after each step.`}</p>
          </div>
          {tooLittle ? <p className="text-muted">Not enough DLNS data to chart the win chance.</p> : null}
          <p className="text-meta text-muted wide:hidden">Swipe sideways to see all {viewSteps.length} steps.</p>
          <div className="thin-scroll overflow-x-auto" role="region" aria-label="Draft swing chart" tabIndex={0}>
            <div className="min-w-[1000px]">
              {curve.length > 0 ? <SwingChart curve={curve} steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} mapNumber={mapNumber} /> : null}
              <StepStrip curve={curve} steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} />
            </div>
          </div>
          <DraftTable curve={curve} steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} mapNumber={mapNumber} />
        </div>

        {status === "ready" && !tooLittle ? (
          <Suggestions suggestions={view.suggestions} team1={team1} team2={team2} heroesById={heroesById} mapNumber={mapNumber} teamPercent={[m1, m2]} />
        ) : null}
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[3_1_620px] flex-col gap-6">
          <HeroPool
            heroes={data.heroes}
            steps={viewSteps}
            team1={team1}
            team2={team2}
            selectedHeroId={selectedHeroId}
            onSelect={setSelectedHeroId}
            onDraft={draftHero}
            heroStatsDlns={data.heroStatsDlns}
            heroStatsRanked={data.heroStatsRanked}
            announcement={announcement}
          />
        </div>
        <div className="flex min-w-0 flex-[2_1_400px] flex-col gap-6">
          <TeamComparison team1={team1} team2={team2} stats1={stats1} stats2={stats2} players={data.players} ranks={data.ranks} h2h={h2h} />
          <ComfortHeroes teams={[team1, team2]} stats={[stats1, stats2]} heroesById={heroesById} />
        </div>
      </div>

      {/* Full width below the two columns, so the columns end close together on wide screens. */}
      <Rosters teams={[team1, team2]} players={data.players} ranks={data.ranks} />

      {trackRecordSlot}
    </>
  );
}

"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { DEFAULT_ORDERS, applyHero, currentStep, doneCount, formatOf, isComplete, parsePickBanOrder, swapSides, undoLast, type DraftStep } from "@/lib/draft";
import { mirrorPrediction, sharedSteps, tooLittleData } from "@/lib/prediction";
import { percentPair, seriesChanceWithCurrentMap, type BestOf } from "@/lib/probability";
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
import type { Pair, PredictData, PredictError, Status } from "./types";
import { OFFLINE_TEXT, WinChanceCard } from "./WinChanceCard";

/** For "On maps like this one, where the favourite had 60 to 70%, underdogs won 12 of 38 test maps." */
function upsetFacts(record: TrackRecord, pTeam1Map: number): { band: string; underdogWins: number; maps: number } | null {
  const fav = Math.max(pTeam1Map, 1 - pTeam1Map);
  const bin = record.calibration.find((b) => fav >= b.from && (fav < b.to || b.to >= 1));
  if (!bin || bin.maps === 0) return null;
  const band = bin.to >= 1 ? `${Math.round(bin.from * 100)}% or more` : `${Math.round(bin.from * 100)} to ${Math.round(bin.to * 100)}%`;
  return { band, underdogWins: bin.maps - bin.favouriteWon, maps: bin.maps };
}

function firstSuggestion(prediction: Prediction | null, steps: DraftStep[]): number | null {
  const current = currentStep(steps);
  const used = new Set(steps.flatMap((s) => (s.heroId ? [s.heroId] : [])));
  const now = prediction?.suggestions?.find((s) => s.when === "now" && s.forTeam === current?.team);
  return now?.items.find((i) => !used.has(i.heroId))?.heroId ?? null;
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
  const [prediction, setPrediction] = useState<Prediction | null>(data.initial.prediction);
  // The teams and draft the current prediction answers, so the chart never shows an answer to another question.
  const [predictedFor, setPredictedFor] = useState<{ pair: Pair; steps: DraftStep[] } | null>(
    data.initial.prediction ? { pair: data.initial.pair, steps: data.initial.steps } : null,
  );
  const [status, setStatus] = useState<Status>(data.initial.prediction ? "ready" : "error");
  const [error, setError] = useState<PredictError | null>(data.initial.error);
  const [selectedHeroId, setSelectedHeroId] = useState<number | null>(() => firstSuggestion(data.initial.prediction, data.initial.steps));
  const [announcement, setAnnouncement] = useState("");
  // The match the page was opened for; dropped once the viewer picks other teams.
  const [pinnedId, setPinnedId] = useState<string | undefined>(data.initial.matchId);
  const requestId = useRef(0);
  const inFlight = useRef<AbortController | null>(null);

  const open = resolveOpenMatch(data.matches, pair, pinnedId);
  const match = open?.match;
  const mapNumber = match?.currentMap?.mapNumber ?? 1;

  const requestPrediction = useCallback(
    async (nextPair: Pair, nextSteps: DraftStep[]) => {
      const id = ++requestId.current;
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;
      setStatus("loading");
      const found = resolveOpenMatch(data.matches, nextPair, pinnedId);
      const body: PredictRequest = {
        matchId: found?.match.id,
        team1Id: nextPair.a,
        team2Id: nextPair.b,
        bestOf: found?.match.bestOf ?? 3,
        mapNumber: found?.match.currentMap?.mapNumber ?? 1,
        draft: { format: formatOf(nextSteps), steps: nextSteps },
      };
      try {
        const res = await fetch("/api/predict", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (id !== requestId.current) return;
        if (res.ok) {
          // The route handler has already validated the model's answer.
          setPrediction((await res.json()) as Prediction);
          setPredictedFor({ pair: nextPair, steps: nextSteps });
          setStatus("ready");
          setError(null);
        } else {
          const payload = (await res.json().catch(() => null)) as { detail?: string } | null;
          setStatus("error");
          setError(payload?.detail === "not_covered" || payload?.detail === "no_pair" ? payload.detail : "unavailable");
        }
      } catch {
        if (controller.signal.aborted || id !== requestId.current) return;
        setStatus("error");
        setError("network");
      }
    },
    [data.matches, pinnedId],
  );

  // What the page shows: the model's view, mirrored when the teams are swapped.
  const flipped = pair.flipped;
  const team1 = teamsById.get(flipped ? pair.b : pair.a)!;
  const team2 = teamsById.get(flipped ? pair.a : pair.b)!;
  const view = prediction ? (flipped ? mirrorPrediction(prediction) : prediction) : null;
  const viewSteps = flipped ? swapSides(steps) : steps;
  // The score in the order of pair.a and pair.b, whichever way round the match lists the teams.
  const listed = match?.score ?? ([0, 0] as const);
  const score = open?.flipped ? ([listed[1], listed[0]] as const) : listed;
  const viewScore = (flipped ? [score[1], score[0]] : [score[0], score[1]]) as [number, number];
  // The real score only counts in the real format; another format is a what-if that starts at 0 to 0.
  const formatScore = match && match.bestOf === bestOf ? viewScore : ([0, 0] as const);
  const seriesP = view ? seriesChanceWithCurrentMap({ pCurrentMap: view.pTeam1Map, pLaterMaps: view.beforeDraft.pTeam1Map, bestOf, score: formatScore }) : null;
  const beforeSeriesP = view
    ? seriesChanceWithCurrentMap({ pCurrentMap: view.beforeDraft.pTeam1Map, pLaterMaps: view.beforeDraft.pTeam1Map, bestOf, score: formatScore })
    : null;
  const tooLittle = view ? tooLittleData(view) : false;
  // The chart only shows what the last answer said about these two teams, up to the steps both drafts share.
  const samePair = predictedFor !== null && predictedFor.pair.a === pair.a && predictedFor.pair.b === pair.b;
  const shared = samePair && predictedFor ? sharedSteps(predictedFor.steps, steps) : -1;
  const answeredCurve = view?.draftCurve ?? (view && predictedFor ? [{ step: doneCount(predictedFor.steps), pTeam1Map: view.pTeam1Map }] : []);
  const curve = tooLittle || !samePair ? [] : answeredCurve.filter((c) => c.step <= shared);
  // Without the model's step-by-step curve there is nothing to chart (brief 6.5): the strip and the table stay.
  const hasCurve = Boolean(view?.draftCurve) && curve.length > 0;
  const draftState = doneCount(steps) === 0 ? "draft not started" : isComplete(steps) ? "draft complete" : "draft in progress";
  const done = doneCount(viewSteps);
  const bans = viewSteps.filter((s) => s.action === "ban").length / 2;
  const h2h = headToHead(data.matches, team1.id, team2.id);
  const [m1, m2] = view ? percentPair(view.pTeam1Map) : [50, 50];
  // One live region, always mounted: it announces new win chances, and also when there is none any more.
  const liveSummary =
    status === "error"
      ? `${OFFLINE_TEXT[error ?? "unavailable"].title}.`
      : !view || seriesP === null || status !== "ready"
        ? ""
        : tooLittle
        ? "Not enough data to call this match."
        : `${team1.name} ${percentPair(seriesP)[0]}%, ${team2.name} ${percentPair(seriesP)[1]}% to win the series. Map ${mapNumber}: ${m1}% to ${m2}%.`;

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
    const nextSteps = found?.match.currentMap?.steps ?? parsePickBanOrder(DEFAULT_ORDERS["3-ban"]);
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
        draftState={draftState}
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
        error={error}
        upset={view ? upsetFacts(data.trackRecord, view.pTeam1Map) : null}
        onRetry={() => void requestPrediction(pair, steps)}
        onUndo={undo}
        onReset={reset}
        canUndo={canUndo}
        canReset={canReset}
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
          {!hasCurve ? (
            <p className="text-muted">
              {tooLittle
                ? "Not enough DLNS data to chart the win chance."
                : view && !view.draftCurve
                  ? "The model gives no win chance per step, so there is no chart; the table has the current chance."
                  : "No win chances to chart for this draft yet."}
            </p>
          ) : null}
          <p className="text-meta text-muted wide:hidden">Swipe sideways to see all {viewSteps.length} steps.</p>
          <div className="thin-scroll overflow-x-auto" role="region" aria-label="Draft swing chart" tabIndex={0}>
            <div className="min-w-[1000px]">
              {hasCurve ? <SwingChart curve={curve} steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} mapNumber={mapNumber} /> : null}
              <StepStrip curve={curve} steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} />
            </div>
          </div>
          <DraftTable curve={curve} steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} mapNumber={mapNumber} />
        </div>

        {view?.suggestions && status === "ready" && !tooLittle ? (
          <Suggestions suggestions={view.suggestions} steps={viewSteps} team1={team1} team2={team2} heroesById={heroesById} mapNumber={mapNumber} teamPercent={[m1, m2]} />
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

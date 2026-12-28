import type { ReactNode } from "react";
import { HeroCard, HeroIcon, TeamBadge, TeamSwatch, teamFill } from "@/components/marks";
import type { Hero } from "@/lib/deadlock-api";
import { currentStep, type DraftStep, type Side } from "@/lib/draft";
import type { Team } from "@/lib/schemas";

function PickSlot({ step, index, side, hero, isCurrent }: { step: DraftStep; index: number; side: Side; hero?: Hero; isCurrent: boolean }) {
  return (
    <li aria-current={isCurrent ? "step" : undefined} className="flex min-w-0 flex-col gap-1 text-meta leading-snug">
      {hero ? (
        <>
          <HeroCard hero={hero} sizes="(min-width: 1100px) 80px, (min-width: 640px) 16vw, 33vw" className="rounded-t" />
          <span aria-hidden="true" className={`-mt-1 h-1 rounded-b ${teamFill(side)}`} />
          <span className="font-semibold">{hero.name}</span>
          <span className="text-muted">Step {step.step}</span>
        </>
      ) : isCurrent ? (
        <>
          <span className="flex aspect-[280/380] w-full items-center justify-center rounded bg-ground text-center font-semibold text-ink outline-2 -outline-offset-2 outline-ink">
            Picking now
          </span>
          <span className="font-semibold">Step {step.step}</span>
        </>
      ) : (
        <>
          <span className="flex aspect-[280/380] w-full items-center justify-center rounded bg-inset text-faint">Pick {index + 1}</span>
          <span className="text-muted">Step {step.step}</span>
        </>
      )}
    </li>
  );
}

function BanSlot({ step, index, hero, isCurrent }: { step: DraftStep; index: number; hero?: Hero; isCurrent: boolean }) {
  return (
    <li aria-current={isCurrent ? "step" : undefined} className="flex items-center gap-2">
      {hero ? (
        <HeroIcon hero={hero} size={40} banned />
      ) : (
        <span className={`size-10 flex-none rounded ${isCurrent ? "bg-ground outline-2 -outline-offset-2 outline-ink" : "bg-inset"}`} />
      )}
      <span className="flex flex-col text-meta leading-snug">
        <span className={hero || isCurrent ? "font-semibold" : "text-faint"}>{hero ? hero.name : isCurrent ? "Banning now" : `Ban ${index + 1}`}</span>
        <span className="text-muted">{hero ? `Ban, step ${step.step}` : `Step ${step.step}`}</span>
      </span>
    </li>
  );
}

/**
 * One team's half of a draft: its picks as hero cards, its bans as struck icons. Read-only, so match pages show
 * recorded drafts with it; `note` replaces the step counts in the header, for example with the map's result.
 */
export function TeamDraft(props: { side: Side; team: Team; steps: DraftStep[]; current?: DraftStep; heroesById: Map<number, Hero>; note?: ReactNode }) {
  const { side, team, steps, current, heroesById } = props;
  const picks = steps.filter((s) => s.team === side && s.action === "pick");
  const bans = steps.filter((s) => s.team === side && s.action === "ban");
  const done = (list: DraftStep[]) => list.filter((s) => s.heroId !== undefined).length;
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <TeamBadge code={team.code} side={side} size={32} />
        <h3 className="text-body font-semibold">{team.name}</h3>
        <span className="ml-auto text-meta text-muted">
          {props.note ?? `Picks ${done(picks)} of ${picks.length}, bans ${done(bans)} of ${bans.length}`}
        </span>
      </div>
      <ol aria-label={`${team.name} picks`} className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-6">
        {picks.map((s, i) => (
          <PickSlot key={s.step} step={s} index={i} side={side} hero={s.heroId ? heroesById.get(s.heroId) : undefined} isCurrent={current?.step === s.step} />
        ))}
      </ol>
      <ul aria-label={`${team.name} bans`} className="flex flex-wrap gap-x-[18px] gap-y-2.5">
        {bans.map((s, i) => (
          <BanSlot key={s.step} step={s} index={i} hero={s.heroId ? heroesById.get(s.heroId) : undefined} isCurrent={current?.step === s.step} />
        ))}
      </ul>
    </div>
  );
}

/**
 * The two team rows with the "On the clock" panel between them (build brief, 6.4). The countdown ring only
 * belongs here once a live draft feed exists (open decision 4); without one, the panel names the step and offers
 * the draft simulator's undo and reset.
 */
export function DraftBoard(props: {
  steps: DraftStep[];
  team1: Team;
  team2: Team;
  heroesById: Map<number, Hero>;
  onUndo: () => void;
  onReset: () => void;
  canUndo: boolean;
  canReset: boolean;
}) {
  const current = currentStep(props.steps);
  const onClock = current ? (current.team === 1 ? props.team1 : props.team2) : undefined;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 board:grid-cols-[minmax(0,1fr)_176px_minmax(0,1fr)]">
      <TeamDraft side={1} team={props.team1} steps={props.steps} current={current} heroesById={props.heroesById} />
      <div className="flex flex-col items-center gap-2.5 rounded bg-raised px-3 pt-4 pb-5 text-center">
        {/* Takes the focus when Undo or Reset turns itself off. */}
        <h3 id="clock-h" tabIndex={-1} className="text-body font-semibold">
          On the clock
        </h3>
        {current && onClock ? (
          <>
            <p className="flex flex-col leading-tight">
              <span className="text-number font-bold tabular-nums">Step {current.step}</span>
              <span className="text-meta text-muted">of {props.steps.length}</span>
            </p>
            <p className="inline-flex items-center gap-2">
              <TeamSwatch side={current.team} size={12} />
              {onClock.name} {current.action}
            </p>
            <p className="text-meta text-muted">
              Choose a hero in the <a href="#hero-pool">hero pool</a> to fill this step.
            </p>
          </>
        ) : (
          <p className="font-semibold">Draft complete</p>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={props.onUndo}
            disabled={!props.canUndo}
            className="min-h-11 rounded bg-line px-3 text-ink hover:bg-field-border disabled:cursor-not-allowed disabled:bg-inset disabled:text-faint"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={props.onReset}
            disabled={!props.canReset}
            className="min-h-11 rounded bg-line px-3 text-ink hover:bg-field-border disabled:cursor-not-allowed disabled:bg-inset disabled:text-faint"
          >
            Reset
          </button>
        </div>
      </div>
      <TeamDraft side={2} team={props.team2} steps={props.steps} current={current} heroesById={props.heroesById} />
    </div>
  );
}

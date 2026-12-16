import { LocalTime } from "@/components/LocalTime";
import type { BestOf } from "@/lib/probability";
import type { Team } from "@/lib/schemas";
import type { MatchLite } from "@/lib/teams";

const FORMATS: readonly BestOf[] = [1, 3, 5];

function SwapButton({ onSwap, className }: { onSwap: () => void; className: string }) {
  return (
    <button
      type="button"
      aria-label="Swap teams"
      onClick={onSwap}
      className={`size-11 items-center justify-center rounded bg-raised text-ink hover:bg-raised-selected ${className}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8h15l-4-4M20 16H5l4 4" />
      </svg>
    </button>
  );
}

function TeamSelect(props: { id: string; label: string; value: string; other: string; teams: Team[]; onChange: (id: string) => void }) {
  return (
    // Phones: label beside the select, so the select gets the row's width and team names fit. From 1024px: label above.
    <div className="grid min-w-0 grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-2 lg:flex lg:flex-col lg:items-stretch lg:gap-1">
      <label htmlFor={props.id} className="text-meta text-muted">
        {props.label}
      </label>
      <select
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className="min-h-11 w-full min-w-0 rounded border border-field-border bg-ground px-3 text-ink lg:w-52"
      >
        {/* The team chosen in the other select is disabled here: the same team can't play itself. */}
        {props.teams.map((t) => (
          <option key={t.id} value={t.id} disabled={t.id === props.other}>
            {t.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Title, match line and the controls: two teams, swap, format (build brief, 6.2). */
export function MatchSection(props: {
  team1: Team;
  team2: Team;
  teams: Team[];
  match: MatchLite | undefined;
  score: readonly [number, number];
  mapNumber: number;
  draftState: string;
  bestOf: BestOf;
  onBestOf: (b: BestOf) => void;
  onTeam: (slot: 1 | 2, teamId: string) => void;
  onSwap: () => void;
}) {
  const { team1, team2, match } = props;
  return (
    <section aria-labelledby="match-h" className="section-x-sm flex flex-wrap items-end justify-between gap-x-8 gap-y-4 rounded bg-surface py-5">
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-1">
        <h1 id="match-h" className="text-number font-bold leading-tight">
          {team1.name} vs {team2.name}
        </h1>
        {match ? (
          <>
            <p className="text-muted">
              {match.division} division, {match.shift}, {match.round}. <LocalTime iso={match.start} />.
            </p>
            <p className="text-muted">
              Best of {match.bestOf}. Series {props.score[0]} to {props.score[1]}, map {props.mapNumber} of {match.bestOf}, {props.draftState}.
              {match.slmnUrl ? (
                <>
                  {" "}
                  <a href={match.slmnUrl}>Match page on SLMN.GG</a>
                </>
              ) : null}
            </p>
          </>
        ) : (
          <p className="text-muted">Not a scheduled DLNS match: a what-if between two teams, starting from an empty draft.</p>
        )}
      </div>
      <form
        aria-label="Choose the match"
        // Phones: one row per select, then the format toggles with the swap at the end of their row. From 1024px
        // everything sits inline beside the title, with the swap between the selects. Each layout has its own swap
        // button (the other is display: none), so the tab order follows what is on screen.
        className="flex w-full flex-col gap-3 lg:w-auto lg:flex-row lg:flex-wrap lg:items-end"
        onSubmit={(e) => e.preventDefault()}
      >
        <TeamSelect id="team-1" label="Team 1" value={team1.id} other={team2.id} teams={props.teams} onChange={(id) => props.onTeam(1, id)} />
        <SwapButton onSwap={props.onSwap} className="hidden lg:inline-flex" />
        <TeamSelect id="team-2" label="Team 2" value={team2.id} other={team1.id} teams={props.teams} onChange={(id) => props.onTeam(2, id)} />
        <div className="flex items-center justify-between gap-3 lg:contents">
        {/* The floated legend joins the flex row like any child, so "Format" can sit beside the toggles on phones. */}
        <fieldset className="m-0 flex min-w-0 items-center gap-2 border-0 p-0 lg:flex-col lg:items-start lg:gap-1">
          <legend className="float-left w-[3.75rem] p-0 text-meta text-muted lg:w-auto">Format</legend>
          <div className="flex gap-0.5">
            {FORMATS.map((n, i) => {
              const pressed = props.bestOf === n;
              const corners = i === 0 ? "rounded-l" : i === FORMATS.length - 1 ? "rounded-r" : "";
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => props.onBestOf(n)}
                  className={`min-h-11 min-w-[52px] ${corners} ${pressed ? "bg-ink font-bold text-ground" : "bg-raised text-muted hover:text-ink"}`}
                >
                  Bo{n}
                </button>
              );
            })}
          </div>
        </fieldset>
        <SwapButton onSwap={props.onSwap} className="inline-flex lg:hidden" />
        </div>
      </form>
    </section>
  );
}

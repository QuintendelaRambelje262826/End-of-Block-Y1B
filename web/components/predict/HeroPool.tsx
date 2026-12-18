"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Hero, RankedHeroStats } from "@/lib/deadlock-api";
import { currentStep, type DraftStep } from "@/lib/draft";
import { formatCount, noHeroesText } from "@/lib/format";
import { toPercent } from "@/lib/probability";
import type { Role, Team } from "@/lib/schemas";

const ROLES: readonly Role[] = ["brawler", "marksman", "mystic", "healer", "assassin"];
/** A rate needs at least this many maps before it is shown as a percentage (build brief, section 9). */
const MIN_MAPS = 5;

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Usage = { action: "ban" | "pick"; side: 1 | 2; step: number };

/**
 * All heroes as buttons, with search and a role filter (build brief, 6.7). Selecting a hero shows its detail;
 * the detail's button fills the step on the clock, which is how the draft simulator moves forward.
 */
export function HeroPool(props: {
  heroes: Hero[];
  steps: DraftStep[];
  team1: Team;
  team2: Team;
  selectedHeroId: number | null;
  /** null clears the selection: clicking the selected hero again closes its detail. */
  onSelect: (heroId: number | null) => void;
  onDraft: (heroId: number) => void;
  heroStatsDlns: Record<string, { maps: number; won: number }>;
  heroStatsRanked: RankedHeroStats | null;
  announcement: string;
}) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const usage = new Map<number, Usage>();
  for (const s of props.steps) if (s.heroId !== undefined) usage.set(s.heroId, { action: s.action, side: s.team, step: s.step });
  const teamOf = (side: 1 | 2) => (side === 1 ? props.team1 : props.team2);
  const q = normalise(query);
  const shown = props.heroes.filter((h) => (role === "all" || h.role === role) && normalise(h.name).includes(q));
  const selected = props.heroes.find((h) => h.id === props.selectedHeroId);
  const current = currentStep(props.steps);

  return (
    <section id="hero-pool" aria-labelledby="pool-h" className="section-x-sm flex scroll-mt-4 flex-col gap-4 rounded bg-surface py-6">
      <h2 id="pool-h" className="text-title font-semibold">
        Hero pool
      </h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-[1_1_220px] flex-col gap-1">
          <label htmlFor="hero-search" className="text-meta text-muted">
            Search heroes
          </label>
          <span className="relative flex">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="absolute top-[13px] left-3 text-muted">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id="hero-search"
              type="search"
              placeholder="Hero name"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-11 flex-1 rounded border border-field-border bg-ground pr-3 pl-[38px] text-ink"
            />
          </span>
        </div>
        <div role="group" aria-label="Filter by role" className="flex flex-wrap gap-1">
          {(["all", ...ROLES] as const).map((r) => {
            const pressed = role === r;
            return (
              <button
                key={r}
                type="button"
                aria-pressed={pressed}
                onClick={() => setRole(r)}
                className={`min-h-11 rounded px-3.5 ${pressed ? "bg-ink font-bold text-ground" : "bg-raised text-ink hover:bg-raised-selected"}`}
              >
                {r === "all" ? "All" : cap(r)}
              </button>
            );
          })}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {shown.length === props.heroes.length ? "" : `${shown.length} of ${props.heroes.length} heroes shown.`}
      </p>
      {/* The sticky detail below is confined to this container: it never covers the heading or the filters. */}
      <div className="flex flex-col gap-4">
        {shown.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
            {shown.map((h) => {
              const use = usage.get(h.id);
              const isSelected = h.id === props.selectedHeroId;
              const state = use ? (use.action === "ban" ? "banned" : `picked by ${teamOf(use.side).name}`) : isSelected ? "selected" : "available";
              const badge = use ? (use.action === "ban" ? "Ban" : teamOf(use.side).code) : null;
              const badgeTone = !use ? "" : use.action === "ban" ? "bg-ground px-1 text-ink" : use.side === 1 ? "bg-team-1 px-1 text-on-team" : "hatch bg-team-2 p-0.5 text-on-team";
              return (
                <button
                  key={h.id}
                  type="button"
                  // Starts with exactly what the tile shows, name and badge, then role and state (WCAG 2.5.3, label in name).
                  aria-label={`${h.name}${badge ? `, ${badge}` : ""}, ${h.role}, ${state}`}
                  aria-pressed={isSelected}
                  onClick={() => props.onSelect(isSelected ? null : h.id)}
                  // The selected state is an inset ring, not an outline, so the focus outline still shows on top of it.
                  className={`relative flex min-h-11 flex-col items-center gap-1.5 rounded px-1 pt-2.5 pb-2 text-ink ${isSelected ? "bg-raised-selected shadow-[inset_0_0_0_2px_var(--color-ink)]" : "bg-raised hover:bg-raised-selected"}`}
                >
                  <Image
                    src={h.icon}
                    alt=""
                    width={52}
                    height={52}
                    className={`block size-13 rounded ${use ? (use.action === "ban" ? "opacity-40 grayscale" : "opacity-45") : ""}`}
                  />
                  <span className="text-center text-meta leading-tight">{h.name}</span>{" "}
                  {badge ? (
                    <span className={`absolute top-1 right-1 rounded text-meta leading-[18px] font-bold ${badgeTone}`}>
                      {use?.action === "pick" && use.side === 2 ? <span className="block rounded-[2px] bg-team-2 px-1 leading-[14px]">{badge}</span> : badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-muted">{noHeroesText(query, role)}</p>
        )}
        {selected ? (
          <HeroDetail
            hero={selected}
            use={usage.get(selected.id)}
            current={current}
            teamOf={teamOf}
            dlns={props.heroStatsDlns[String(selected.id)]}
            ranked={props.heroStatsRanked ? (props.heroStatsRanked[String(selected.id)] ?? null) : undefined}
            onDraft={props.onDraft}
          />
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">
        {props.announcement}
      </p>
    </section>
  );
}

function HeroDetail(props: {
  hero: Hero;
  use?: Usage;
  current?: DraftStep;
  teamOf: (side: 1 | 2) => Team;
  dlns?: { maps: number; won: number };
  /** undefined: the API could not be reached; null: no ranked games for this hero. */
  ranked: { wins: number; matches: number } | null | undefined;
  onDraft: (heroId: number) => void;
}) {
  const { hero, use, current, dlns, ranked } = props;
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // While the panel sticks to the bottom of the screen, the page keeps that much room free when it scrolls a
  // focused element into view, so the panel never hides the hero tile that has focus (WCAG 2.4.11, technique C43).
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => {
      root.style.scrollPaddingBottom = getComputedStyle(el).position === "sticky" ? `${el.offsetHeight + 24}px` : "";
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      root.style.scrollPaddingBottom = "";
    };
  }, []);

  const dlnsLine = dlns
    ? `DLNS: picked in ${dlns.maps} ${dlns.maps === 1 ? "map" : "maps"}, won ${dlns.won}${dlns.maps >= MIN_MAPS ? ` (${Math.round((dlns.won / dlns.maps) * 100)}%)` : ""}.`
    : "DLNS: no picks in the data yet.";
  const rankedLine =
    ranked === undefined
      ? "Ranked games (Deadlock API): not available right now."
      : ranked === null || ranked.matches === 0
        ? "Ranked games, Phantom and up, last 30 days (Deadlock API): no games."
        : `Ranked games, Phantom and up, last 30 days (Deadlock API): won ${toPercent(ranked.wins / ranked.matches)}% of ${formatCount(ranked.matches)}.`;

  return (
    // Sticky only on screens at least 640px tall: on short or zoomed screens it would cover the hero grid (WCAG 1.4.10).
    <div
      ref={panel}
      className="z-10 flex flex-wrap items-center gap-x-4 gap-y-3 rounded bg-raised px-4 py-3 shadow-[0_8px_24px_rgb(0_0_0/0.45)] [@media(min-height:40rem)]:sticky [@media(min-height:40rem)]:bottom-3"
    >
      <Image src={hero.icon} alt="" width={56} height={56} className="size-14 rounded" />
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
        <h3 ref={heading} tabIndex={-1} className="text-body font-semibold">
          {hero.name}, {hero.role}
        </h3>
        <p>{dlnsLine}</p>
        <p className="text-muted">{rankedLine}</p>
      </div>
      {use ? (
        <p className="text-muted">{use.action === "ban" ? `Banned by ${props.teamOf(use.side).name} at step ${use.step}.` : `Picked by ${props.teamOf(use.side).name} at step ${use.step}.`}</p>
      ) : current ? (
        <button
          type="button"
          onClick={() => {
            props.onDraft(hero.id);
            // The button gives way to "Picked by ...": keep the keyboard user in the panel instead of on <body>.
            heading.current?.focus();
          }}
          className="min-h-11 rounded bg-ink px-4 font-semibold text-ground"
        >
          {current.action === "ban" ? "Ban" : "Pick"} {hero.name} for {props.teamOf(current.team).name}, step {current.step}
        </button>
      ) : (
        <p className="text-muted">The draft is complete.</p>
      )}
    </div>
  );
}

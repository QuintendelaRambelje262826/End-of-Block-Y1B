"use client";

import { useState } from "react";
import { HeroFilters, matchesFilters, type RoleFilter } from "@/components/HeroFilters";
import { HeroIcon } from "@/components/marks";
import type { Hero } from "@/lib/deadlock-api";
import { MIN_MAPS_FOR_RATE, capitalise, formatCount, noHeroesText, plural, ratePercent } from "@/lib/format";
import { toPercent } from "@/lib/probability";

export type HeroRow = {
  hero: Hero;
  /** DLNS maps picked, won and banned. */
  picks: number;
  won: number;
  bans: number;
  /** Ranked games, Phantom and up, last 30 days; null when the Deadlock API had nothing. */
  ranked: { wins: number; matches: number } | null;
};

const COLUMNS = {
  name: { label: "Hero", caption: "name", align: "left" },
  role: { label: "Role", caption: "role", align: "left" },
  picks: { label: "DLNS picked", caption: "DLNS picks", align: "right" },
  winRate: { label: "DLNS won", caption: "DLNS win rate", align: "right" },
  bans: { label: "DLNS banned", caption: "DLNS bans", align: "right" },
  ranked: { label: "Ranked win rate", caption: "ranked win rate", align: "right" },
} as const;

export type SortKey = keyof typeof COLUMNS;
export type Sort = { key: SortKey; descending: boolean };

/** Names and roles start at A, numbers at the highest. */
const startsDescending = (key: SortKey) => key !== "name" && key !== "role";

/** What a column sorts by; null when a hero has no rate to show. */
function sortValue(row: HeroRow, key: SortKey): number | string | null {
  switch (key) {
    case "name":
      return row.hero.name;
    case "role":
      return row.hero.role;
    case "winRate":
      return row.picks >= MIN_MAPS_FOR_RATE ? row.won / row.picks : null;
    case "ranked":
      return row.ranked && row.ranked.matches > 0 ? row.ranked.wins / row.ranked.matches : null;
    default:
      return row[key];
  }
}

export function compareHeroRows(a: HeroRow, b: HeroRow, sort: Sort): number {
  const byName = a.hero.name.localeCompare(b.hero.name);
  const x = sortValue(a, sort.key);
  const y = sortValue(b, sort.key);
  // Heroes without a rate go last whichever way the column runs: they are not the lowest rates.
  if (x === null || y === null) return Number(x === null) - Number(y === null) || byName;
  const order = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
  return (sort.descending ? -order : order) || byName;
}

function SortHeader({ column, sort, onSort }: { column: SortKey; sort: Sort; onSort: (key: SortKey) => void }) {
  const { label, align } = COLUMNS[column];
  const active = sort.key === column;
  const right = align === "right";
  return (
    <th scope="col" aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined} className={`p-0 ${right ? "text-right" : "text-left"}`}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex min-h-11 items-center gap-1 rounded px-2 hover:text-ink ${active ? "font-semibold text-ink" : ""} ${right ? "flex-row-reverse" : ""}`}
      >
        {label}
        <span aria-hidden="true" className={active ? "" : "invisible"}>
          {active && !sort.descending ? "↑" : "↓"}
        </span>
      </button>
    </th>
  );
}

/** "103 maps, 46%", or a muted word when there is nothing to count. */
function CountCell({ count, rate, none }: { count: string | null; rate: string | null; none: string }) {
  return (
    <td className="text-right">
      {count ?? <span className="text-muted">{none}</span>}
      {count && rate ? <span className="text-muted">, {rate}</span> : null}
    </td>
  );
}

/** Every hero with its DLNS picks, wins and bans and its ranked win rate, in one table that searches, filters and sorts. */
export function HeroTable({ rows, draftedMaps, rankedAvailable }: { rows: HeroRow[]; draftedMaps: number; rankedAvailable: boolean }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [sort, setSort] = useState<Sort>({ key: "picks", descending: true });
  const shown = rows.filter((r) => matchesFilters(r.hero, query, role)).sort((a, b) => compareHeroRows(a, b, sort));

  function onSort(key: SortKey) {
    setSort((s) => ({ key, descending: s.key === key ? !s.descending : startsDescending(key) }));
  }

  return (
    <div className="flex flex-col gap-4">
      <HeroFilters id="hero-table-search" query={query} onQuery={setQuery} role={role} onRole={setRole} />
      <p className="sr-only" aria-live="polite">
        {shown.length === rows.length ? "" : `${shown.length} of ${rows.length} heroes shown.`}
      </p>
      {shown.length === 0 ? <p className="text-muted">{noHeroesText(query, role)}</p> : null}
      {shown.length > 0 ? (
        // Scrolls sideways on phones, so it takes keyboard focus (WCAG 2.1.1).
        <div className="thin-scroll overflow-x-auto" role="region" aria-label="Heroes table" tabIndex={0}>
          <table className="data-table min-w-[760px]">
            <caption className="sr-only">
              Heroes, sorted by {COLUMNS[sort.key].caption}
            </caption>
            <thead>
              <tr>
                {(Object.keys(COLUMNS) as SortKey[]).map((column) => (
                  <SortHeader key={column} column={column} sort={sort} onSort={onSort} />
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map(({ hero, picks, won, bans, ranked }) => (
                <tr key={hero.id}>
                  <th scope="row" className="text-left font-semibold">
                    <span className="flex items-center gap-2.5">
                      <HeroIcon hero={hero} size={32} />
                      {hero.name}
                    </span>
                  </th>
                  <td className="text-left">{capitalise(hero.role)}</td>
                  <CountCell count={picks > 0 ? plural(picks, "map") : null} rate={ratePercent(picks, draftedMaps)} none="Not picked" />
                  <CountCell count={picks > 0 ? `${won} of ${picks}` : null} rate={ratePercent(won, picks)} none="None" />
                  <CountCell count={bans > 0 ? plural(bans, "map") : null} rate={ratePercent(bans, draftedMaps)} none="Not banned" />
                  <td className="text-right">
                    {ranked && ranked.matches > 0 ? (
                      <>
                        {toPercent(ranked.wins / ranked.matches)}% <span className="text-muted">of {formatCount(ranked.matches)}</span>
                      </>
                    ) : (
                      <span className="text-muted">{rankedAvailable ? "No games" : "Not available"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

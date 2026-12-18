"use client";

import Image from "next/image";
import { useState } from "react";
import type { Hero } from "@/lib/deadlock-api";
import { formatCount, noHeroesText, ratePercent } from "@/lib/format";
import { toPercent } from "@/lib/probability";
import type { Role } from "@/lib/schemas";

const ROLES: readonly Role[] = ["brawler", "marksman", "mystic", "healer", "assassin"];
/** A rate needs at least this many maps before it is shown as a percentage (build brief, section 9). */
const MIN_MAPS = 5;

export type HeroRow = {
  hero: Hero;
  /** DLNS maps picked, won and banned. */
  picks: number;
  won: number;
  bans: number;
  /** Ranked games, Phantom and up, last 30 days; null when the Deadlock API had nothing. */
  ranked: { wins: number; matches: number } | null;
};

export type SortKey = "name" | "role" | "picks" | "winRate" | "bans" | "ranked";
export type Sort = { key: SortKey; descending: boolean };

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The value a column sorts by. Rates from too few maps or games sort below every real rate. */
function sortValue(row: HeroRow, key: SortKey): number | string {
  switch (key) {
    case "name":
      return row.hero.name;
    case "role":
      return row.hero.role;
    case "picks":
      return row.picks;
    case "winRate":
      return row.picks >= MIN_MAPS ? row.won / row.picks : -1;
    case "bans":
      return row.bans;
    case "ranked":
      return row.ranked && row.ranked.matches > 0 ? row.ranked.wins / row.ranked.matches : -1;
  }
}

export function compareHeroRows(a: HeroRow, b: HeroRow, sort: Sort): number {
  const x = sortValue(a, sort.key);
  const y = sortValue(b, sort.key);
  // Rows without a rate (-1) go last whichever way the column runs; they are not the lowest rates.
  if (typeof x === "number" && typeof y === "number" && x < 0 !== y < 0) return x < 0 ? 1 : -1;
  const order = typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : (x as number) - (y as number);
  // Ties fall back to the hero's name, A to Z, whichever way the column runs.
  return (sort.descending ? -order : order) || a.hero.name.localeCompare(b.hero.name);
}

function SortHeader(props: { label: string; column: SortKey; sort: Sort; onSort: (key: SortKey) => void; align: "left" | "right" }) {
  const active = props.sort.key === props.column;
  return (
    <th scope="col" aria-sort={active ? (props.sort.descending ? "descending" : "ascending") : undefined} className={`p-0 ${props.align === "right" ? "text-right" : "text-left"}`}>
      <button
        type="button"
        onClick={() => props.onSort(props.column)}
        className={`inline-flex min-h-11 items-center gap-1 rounded px-2 hover:text-ink ${active ? "font-semibold text-ink" : ""} ${props.align === "right" ? "flex-row-reverse" : ""}`}
      >
        {props.label}
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className={active ? "" : "opacity-0"}>
          <path d={active && !props.sort.descending ? "M6 2 10 8H2Z" : "M6 10 2 4h8Z"} fill="currentColor" />
        </svg>
      </button>
    </th>
  );
}

/**
 * Every hero with its DLNS picks, wins and bans and its ranked win rate, as one table: search, a role filter and
 * sortable columns. Every rate carries its count; DLNS and ranked numbers stay in separate columns.
 */
export function HeroTable({ rows, draftedMaps, rankedAvailable }: { rows: HeroRow[]; draftedMaps: number; rankedAvailable: boolean }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [sort, setSort] = useState<Sort>({ key: "picks", descending: true });
  const q = normalise(query);
  const shown = rows.filter((r) => (role === "all" || r.hero.role === role) && normalise(r.hero.name).includes(q)).sort((a, b) => compareHeroRows(a, b, sort));

  function onSort(key: SortKey) {
    // A new column starts with its most telling order: names A to Z, numbers highest first.
    setSort((s) => (s.key === key ? { key, descending: !s.descending } : { key, descending: key !== "name" && key !== "role" }));
  }

  const pct = (part: number, whole: number) => ratePercent(part, whole, MIN_MAPS);
  const empty = noHeroesText(query, role);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-[1_1_220px] flex-col gap-1">
          <label htmlFor="hero-table-search" className="text-meta text-muted">
            Search heroes
          </label>
          <span className="relative flex">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="absolute top-[13px] left-3 text-muted">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id="hero-table-search"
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
        {shown.length === rows.length ? "" : `${shown.length} of ${rows.length} heroes shown.`}
      </p>
      {shown.length > 0 ? (
        // Scrolls sideways on phones, so it takes keyboard focus (WCAG 2.1.1).
        <div className="thin-scroll overflow-x-auto" role="region" aria-label="Heroes table" tabIndex={0}>
          <table className="data-table min-w-[760px]">
            <caption className="sr-only">
              Heroes, sorted by {sort.key === "winRate" ? "DLNS win rate" : sort.key === "ranked" ? "ranked win rate" : sort.key}, {sort.descending ? "highest first" : "lowest first"}
            </caption>
            <thead>
              <tr>
                <SortHeader label="Hero" column="name" sort={sort} onSort={onSort} align="left" />
                <SortHeader label="Role" column="role" sort={sort} onSort={onSort} align="left" />
                <SortHeader label="DLNS picked" column="picks" sort={sort} onSort={onSort} align="right" />
                <SortHeader label="DLNS won" column="winRate" sort={sort} onSort={onSort} align="right" />
                <SortHeader label="DLNS banned" column="bans" sort={sort} onSort={onSort} align="right" />
                <SortHeader label="Ranked win rate" column="ranked" sort={sort} onSort={onSort} align="right" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.hero.id}>
                  <th scope="row" className="text-left font-semibold">
                    <span className="flex items-center gap-2.5">
                      <Image src={r.hero.icon} alt="" width={32} height={32} className="block size-8 rounded" />
                      {r.hero.name}
                    </span>
                  </th>
                  <td className="text-left">{cap(r.hero.role)}</td>
                  <td className="text-right">
                    {r.picks > 0 ? (
                      <>
                        {r.picks} {r.picks === 1 ? "map" : "maps"}
                        {pct(r.picks, draftedMaps) ? <span className="text-muted">, {pct(r.picks, draftedMaps)}</span> : null}
                      </>
                    ) : (
                      <span className="text-muted">Not picked</span>
                    )}
                  </td>
                  <td className="text-right">
                    {r.picks > 0 ? (
                      <>
                        {r.won} of {r.picks}
                        {pct(r.won, r.picks) ? <span className="text-muted">, {pct(r.won, r.picks)}</span> : null}
                      </>
                    ) : (
                      <span className="text-muted">None</span>
                    )}
                  </td>
                  <td className="text-right">
                    {r.bans > 0 ? (
                      <>
                        {r.bans} {r.bans === 1 ? "map" : "maps"}
                        {pct(r.bans, draftedMaps) ? <span className="text-muted">, {pct(r.bans, draftedMaps)}</span> : null}
                      </>
                    ) : (
                      <span className="text-muted">Not banned</span>
                    )}
                  </td>
                  <td className="text-right">
                    {r.ranked && r.ranked.matches > 0 ? (
                      <>
                        {toPercent(r.ranked.wins / r.ranked.matches)}% <span className="text-muted">of {formatCount(r.ranked.matches)}</span>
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
      ) : (
        <p className="text-muted">{empty}</p>
      )}
    </div>
  );
}

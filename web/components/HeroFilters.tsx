import { capitalise } from "@/lib/format";
import type { Hero } from "@/lib/deadlock-api";
import type { Role } from "@/lib/schemas";

export type RoleFilter = Role | "all";

const FILTERS: readonly RoleFilter[] = ["all", "brawler", "marksman", "mystic", "healer", "assassin"];

const lettersOnly = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Whether a hero passes the search and the role filter. "mokrill" finds Mo & Krill. */
export function matchesFilters(hero: Hero, query: string, role: RoleFilter): boolean {
  return (role === "all" || hero.role === role) && lettersOnly(hero.name).includes(lettersOnly(query));
}

/** The search field and the role buttons above a list of heroes. */
export function HeroFilters(props: { id: string; query: string; onQuery: (query: string) => void; role: RoleFilter; onRole: (role: RoleFilter) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex flex-[1_1_220px] flex-col gap-1">
        <label htmlFor={props.id} className="text-meta text-muted">
          Search heroes
        </label>
        <input
          id={props.id}
          type="search"
          placeholder="Hero name"
          autoComplete="off"
          value={props.query}
          onChange={(e) => props.onQuery(e.target.value)}
          className="min-h-11 rounded border border-field-border bg-ground px-3 text-ink"
        />
      </div>
      <div role="group" aria-label="Filter by role" className="flex flex-wrap gap-1">
        {FILTERS.map((filter) => {
          const pressed = props.role === filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={pressed}
              onClick={() => props.onRole(filter)}
              className={`min-h-11 rounded px-3.5 ${pressed ? "bg-ink font-bold text-ground" : "bg-raised text-ink hover:bg-raised-selected"}`}
            >
              {capitalise(filter)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

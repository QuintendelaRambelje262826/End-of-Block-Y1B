/**
 * Small team and hero marks shared by every section. Team 1 is blue, team 2 orange with the hatch; the team's
 * name or code always sits beside the colour (build brief, section 11).
 */
import Image from "next/image";
import type { Hero } from "@/lib/deadlock-api";

export type Side = 1 | 2;

function teamFill(side: Side) {
  return side === 1 ? "bg-team-1" : "hatch bg-team-2";
}

/**
 * The code badge: BRL, VLV. Decorative, because the team name is always next to it. Team 2's hatch runs round
 * a solid middle, so the code stays readable.
 */
export function TeamBadge({ code, side, size = 44 }: { code: string; side: Side; size?: 32 | 44 }) {
  const box = size === 44 ? "size-11" : "size-8";
  if (side === 1) {
    return (
      <span aria-hidden="true" className={`inline-flex flex-none items-center justify-center rounded bg-team-1 text-meta font-bold text-on-team ${box}`}>
        {code}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={`hatch inline-flex flex-none rounded bg-team-2 ${size === 44 ? "p-[3px]" : "p-0.5"} ${box}`}>
      <span className="inline-flex flex-1 items-center justify-center rounded-[2px] bg-team-2 text-meta font-bold text-on-team">{code}</span>
    </span>
  );
}

/**
 * The code badge of a team shown on its own, outside a match: in ink, because blue and orange belong to team 1
 * and team 2 of a match. Decorative, like TeamBadge: the name is always next to it.
 */
export function TeamCode({ code, size = 44 }: { code: string; size?: 32 | 44 }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex flex-none items-center justify-center rounded bg-line px-1 text-meta font-bold text-ink ${size === 44 ? "h-11 min-w-11" : "h-8 min-w-8"}`}
    >
      {code}
    </span>
  );
}

/** A small square in the team's colour, for headings and legends. */
export function TeamSwatch({ side, size = 10 }: { side: Side; size?: 10 | 12 }) {
  return <span aria-hidden="true" className={`${teamFill(side)} inline-block flex-none rounded ${size === 10 ? "size-2.5" : "size-3"}`} />;
}

export function teamBar(side: Side) {
  return teamFill(side);
}

/** A hero's square icon (128px source). Banned heroes are grey and struck through. */
export function HeroIcon({ hero, size, banned = false, alt = "" }: { hero: Hero; size: number; banned?: boolean; alt?: string }) {
  return (
    <span className="relative block flex-none" style={{ width: size, height: size }}>
      <Image
        src={hero.icon}
        alt={alt}
        width={size}
        height={size}
        className={`block rounded ${banned ? "opacity-50 grayscale" : ""}`}
        style={{ width: size, height: size }}
      />
      {banned ? (
        <svg viewBox="0 0 40 40" className="absolute inset-0 size-full" aria-hidden="true">
          <path d="M5 35 35 5" stroke="var(--color-ink)" strokeWidth="2" />
        </svg>
      ) : null}
    </span>
  );
}

/** A hero's portrait card (280 x 380 source), full width of its slot. */
export function HeroCard({ hero, sizes, className = "" }: { hero: Hero; sizes: string; className?: string }) {
  return (
    <Image
      src={hero.card}
      alt=""
      width={280}
      height={380}
      sizes={sizes}
      className={`block aspect-[280/380] h-auto w-full bg-ground object-cover ${className}`}
    />
  );
}

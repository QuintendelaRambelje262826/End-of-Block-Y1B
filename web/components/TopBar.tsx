import Link from "next/link";
import { NavLinks } from "./NavLinks";

/** Wordmark, navigation and the data label (build brief, 6.1). */
export function TopBar({ dataLabel }: { dataLabel: string }) {
  return (
    <header className="bg-surface">
      <div className="page-x mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-8 gap-y-3 py-3">
        <Link href="/" className="flex items-center gap-2.5 text-ink no-underline">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 3.5a10.5 10.5 0 1 0 6.5 18.8A8.5 8.5 0 0 1 18 3.5z" />
            <path d="M9 17h4M9 13h7" />
          </svg>
          <span className="flex flex-col leading-tight">
            <span className="text-title font-bold">DLNS Predictor</span>
            <span className="text-meta text-muted">Win chances for Deadlock Night Shift matches</span>
          </span>
        </Link>
        <NavLinks />
        <span className="ml-auto rounded bg-line px-2 py-1 text-meta font-semibold">{dataLabel}</span>
      </div>
    </header>
  );
}

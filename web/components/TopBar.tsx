import Link from "next/link";
import { NavLinks } from "./NavLinks";

/** Wordmark, navigation and the data label (build brief, 6.1). */
export function TopBar({ dataLabel }: { dataLabel: string }) {
  const label = <span className="rounded bg-line px-2 py-1 text-meta font-semibold whitespace-nowrap">{dataLabel}</span>;
  return (
    <header className="page-x bg-surface">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-8 gap-y-1 py-3">
        {/* Below 1024px: wordmark and data label on one row, the navigation on its own row that scrolls sideways. */}
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 lg:flex-none">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 text-ink no-underline">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 3.5a10.5 10.5 0 1 0 6.5 18.8A8.5 8.5 0 0 1 18 3.5z" />
              <path d="M9 17h4M9 13h7" />
            </svg>
            <span className="flex flex-col leading-tight">
              <span className="text-title font-bold">DLNS Predictor</span>
              <span className="text-meta text-muted">Win chances for Deadlock Night Shift matches</span>
            </span>
          </Link>
          <span className="lg:hidden">{label}</span>
        </div>
        <NavLinks />
        <span className="ml-auto hidden lg:block">{label}</span>
      </div>
    </header>
  );
}

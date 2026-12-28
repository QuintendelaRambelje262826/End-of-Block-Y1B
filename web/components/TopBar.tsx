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
          <Link href="/" className="flex min-h-11 flex-col justify-center leading-tight text-ink no-underline">
            <span className="text-title font-bold">DLNS Predictor</span>
            <span className="text-meta text-muted">Win chances for Deadlock Night Shift matches</span>
          </Link>
          <span className="lg:hidden">{label}</span>
        </div>
        <NavLinks />
        <span className="ml-auto hidden lg:block">{label}</span>
      </div>
    </header>
  );
}

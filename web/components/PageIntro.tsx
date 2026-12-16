import type { ReactNode } from "react";
import { dataset } from "@/lib/data";

/** The title block of the secondary pages, with the sample-data notice while the sample is in use. */
export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section aria-labelledby="page-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
      <h1 id="page-h" className="text-number font-bold leading-tight">
        {title}
      </h1>
      {children}
      {dataset.sample ? (
        <p className="flex flex-wrap items-center gap-2 text-muted">
          <span className="rounded bg-line px-2 py-0.5 text-meta font-semibold text-ink">Sample data</span>
          The teams, matches and model numbers are fictional until the real DLNS data and model results arrive.
        </p>
      ) : null}
    </section>
  );
}

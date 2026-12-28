"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Predict" },
  { href: "/teams", label: "Teams" },
  { href: "/heroes", label: "Heroes" },
  { href: "/matches", label: "Matches" },
  { href: "/track-record", label: "Track record" },
  { href: "/about", label: "About" },
] as const;

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="thin-scroll flex w-full gap-1 overflow-x-auto lg:w-auto">
      {LINKS.map(({ href, label }) => {
        // The Predict page also lives at /predict/[match id], one per open match.
        const current = href === "/" ? pathname === "/" || pathname.startsWith("/predict/") : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={
              current
                ? "inline-flex min-h-11 flex-none items-center px-3 font-semibold whitespace-nowrap text-ink no-underline shadow-[inset_0_-2px_0_var(--color-ink)]"
                : "inline-flex min-h-11 flex-none items-center px-3 whitespace-nowrap text-muted no-underline hover:text-ink"
            }
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

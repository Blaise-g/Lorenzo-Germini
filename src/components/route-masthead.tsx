import Link from "next/link";

import { ThemeToggle } from "@/components/theme-toggle";
import { RESUME_DATA } from "@/data/resume-data";
import { cn } from "@/lib/utils";

const meta = "font-label text-xs uppercase tracking-[0.12em]";

/** The masthead of a single-column route without the hub's rail: `/writing`
 *  and `/contact`. Lifted out of the writing index unchanged when `/contact`
 *  became its second user; the comments below are the writing index's. */
export function RouteMasthead({ inset }: { inset: string }) {
  return (
    <div className="border-ink border-b-2">
      {/* `py-3`, where `pt-12 pb-4 lg:pt-10` stood: the top value was
        clearance for the fixed toggle, which is inside this row now. */}
      <header className={cn(inset, "py-3 lg:py-4")}>
        <div className="flex items-center justify-between gap-8">
          <Link
            href="/"
            data-identity-name="true"
            className="touch-target font-display text-lg font-semibold tracking-tight underline-offset-4 hover:underline"
          >
            {RESUME_DATA.name}
          </Link>
          {/* The masthead's other half carries cross-route navigation here
            rather than the role label: this route has no rail, so it is the
            only way back to the hub. */}
          {/* `gap-6` between the links and the toggle, `gap-5` inside the
            links: see `hub-shell.tsx` — at gap-5 the toggle's 44px hit area
            crossed `CV`'s. */}
          <div className="flex items-center gap-6">
            <nav
              aria-label="Site"
              className={cn("text-faint flex gap-5 print:hidden", meta)}
            >
              <Link
                href="/"
                className="touch-target hover:text-accent underline-offset-4 hover:underline"
              >
                Home
              </Link>
              <a
                href="/cv"
                className="touch-target hover:text-accent underline-offset-4 hover:underline"
              >
                CV
              </a>
            </nav>
            <ThemeToggle />
          </div>
        </div>
      </header>
    </div>
  );
}

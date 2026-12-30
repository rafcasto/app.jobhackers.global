"use client";

import type { ReactNode } from "react";
import { useSay } from "@/components/text/TextProvider";
import { sayCrumb } from "@/lib/text/menu";

// The one page header for every page, as the applicant-flow mockup draws it (ux-mockup/flow.html): a small crumb
// ("Find & Apply › Apply › Tailor outreach") → h1 at 24px → an optional 16px lede, with the page's actions on the right.
//
// The lede takes the full width of the text column. On a phone the actions drop
// below the text instead of squeezing it into a sliver beside the buttons.
export default function PageHeader({ eyebrow, title, intro, actions, className = "" }: {
  eyebrow?: string;
  title: ReactNode;
  intro?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  const say = useSay();
  return (
    <header className={`flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 ${className}`}>
      <div className="min-w-0 flex-1">
        {eyebrow && <span className="fl-crumb">{sayCrumb(eyebrow, say)}</span>}
        <h1 className="text-2xl leading-tight md:text-2xl">{title}</h1>
        {intro && <p className="fl-lede">{intro}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-6">{actions}</div>}
    </header>
  );
}

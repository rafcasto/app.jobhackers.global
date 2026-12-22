"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { TabItem } from "./MobileChrome";
import { FIRST_GROUP_NO } from "@/lib/flow/steps";

// Desktop shell chrome — the left sidebar, as the applicant-flow mockup draws it (ux-mockup/flow.html).
export const DESKTOP_SIDEBAR_WIDTH = 240;

// One row recipe for every sidebar link (the pages + Settings) so they can't drift apart: text only, 8px radius,
// 32px tall (the sidebar is pointer-only — 44px is the touch target, kept on mobile), active = deep red on the red tint.
const rowCls = (active?: boolean) =>
  `flex items-center gap-2 rounded-sm px-2 min-h-[32px] font-display text-sm w-full text-left transition-colors duration-200 ease-out ${active ? "bg-jh-red-tint font-semibold text-jh-red-deep" : "font-medium text-jh-body hover:bg-jh-mist hover:text-jh-ink"}`;

/** Consecutive rows under the same heading, in order; rows with no group run on their own with `group: null`. */
export function groupTabs(items: readonly TabItem[]): { group: string | null; items: TabItem[] }[] {
  const out: { group: string | null; items: TabItem[] }[] = [];
  for (const it of items) {
    const group = it.group ?? null;
    const last = out[out.length - 1];
    if (last && last.group === group) last.items.push(it);
    else out.push({ group, items: [it] });
  }
  return out;
}

export function DesktopSidebar({ items, onSignOut, signingOut = false, brand, bell, search, action, settingsHref = "/settings", settingsActive = false, settingsLabel = "Settings" }: {
  items: TabItem[]; onSignOut: () => void; signingOut?: boolean; brand: ReactNode; search?: ReactNode;
  /** The notification bell, at the right of the brand. */
  bell?: ReactNode; settingsHref?: string; settingsActive?: boolean;
  /** One button under the search (Add a job). Ink, not red: the page keeps the one red button. */
  action?: ReactNode; settingsLabel?: string;
}) {
  return (
    <aside className="fixed inset-y-0 z-30 flex flex-col border-r border-jh-line bg-white px-3 py-4" style={{ width: DESKTOP_SIDEBAR_WIDTH }} aria-label="Sidebar">
      <div className="flex items-center justify-between gap-2 pb-4 pl-2">{brand}{bell}</div>
      {search && <div className="mb-3">{search}</div>}
      {action && <div className="mb-4">{action}</div>}
      {/* Grouped rows: a numbered heading ("02 Find & Apply") over its rows, 16px between groups, none within.
          Today is entry 1 and carries no heading, so the headings count from FIRST_GROUP_NO. */}
      <nav className="-mx-1 flex-1 space-y-4 overflow-y-auto px-1" aria-label="Primary">
        {(() => { let n = FIRST_GROUP_NO - 1; return groupTabs(items).map(({ group, items: list }, gi) => (
          <div key={group ?? gi}>
            {group && <p className="fl-eyebrow flex items-center gap-2 px-2 pb-1"><span className="font-mono tracking-normal" aria-hidden>{String(++n).padStart(2, "0")}</span>{group}</p>}
            {list.map((item) => (
              <Link key={item.key} href={item.href} className={rowCls(item.active)} aria-current={item.active ? "page" : undefined}>{item.label}</Link>
            ))}
          </div>
        )); })()}
      </nav>
      {/* Account group — separated from the product nav by a hairline + 16px. Settings is navigation, quieter than the
          pages; Sign out is the exit: an 8px gap so it isn't hit reaching for Settings, red tint on hover. */}
      <div className="mt-auto border-t border-jh-line pt-4" aria-label="Account">
        <Link href={settingsHref} className={`${rowCls(settingsActive)} ${settingsActive ? "" : "!text-jh-mute hover:!text-jh-ink"}`} aria-current={settingsActive ? "page" : undefined}>{settingsLabel}</Link>
        <button type="button" onClick={onSignOut} disabled={signingOut}
          className="mt-2 flex min-h-[32px] w-full items-center gap-2 rounded-sm px-2 text-left font-display text-sm font-medium text-jh-mute transition-colors duration-200 ease-out hover:bg-jh-red-tint hover:text-jh-red-deep disabled:opacity-50 disabled:hover:bg-transparent">
          <span aria-live="polite">{signingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </div>
    </aside>
  );
}

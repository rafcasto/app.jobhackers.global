"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { LogOut, Settings } from "lucide-react";
import type { TabItem } from "./MobileChrome";

// Desktop shell chrome — the left sidebar.
export const DESKTOP_SIDEBAR_WIDTH = 232;

// One row recipe for every sidebar link (primary tabs + Settings) so they can't
// drift apart: 8px radius, 36px tall (the sidebar is pointer-only — 44px is the touch target, kept on mobile, and
// at 44px the ~17 rows overflow a 13" laptop), active = red text + icon on the red tint.
const rowCls = (active?: boolean) =>
  `flex items-center gap-3 rounded-sm px-3 min-h-[36px] font-display font-semibold text-sm w-full text-left transition-colors duration-200 ease-out ${active ? "bg-jh-red-soft text-jh-red" : "text-jh-mute hover:bg-jh-mist hover:text-jh-ink"}`;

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

export function DesktopSidebar({ items, onSignOut, signingOut = false, brand, search, action, settingsHref = "/settings", settingsActive = false, settingsLabel = "Settings" }: {
  items: TabItem[]; onSignOut: () => void; signingOut?: boolean; brand: ReactNode; search?: ReactNode; settingsHref?: string; settingsActive?: boolean;
  /** One button under the search (Add a job). Ink, not red: the page keeps the one red button. */
  action?: ReactNode; settingsLabel?: string;
}) {
  return (
    <aside className="fixed inset-y-0 flex flex-col bg-white border-r border-jh-line p-4" style={{ width: DESKTOP_SIDEBAR_WIDTH }} aria-label="Sidebar">
      <div className="mb-8 px-2 pt-1">{brand}</div>
      {search && <div className="-mt-4 mb-6">{search}</div>}
      {action && <div className="-mt-2 mb-6">{action}</div>}
      {/* Grouped rows: a `.section-label` heading over its rows, 16px between groups, 4px within. */}
      <nav className="-mx-1 flex-1 space-y-4 overflow-y-auto px-1" aria-label="Primary">
        {groupTabs(items).map(({ group, items: list }, gi) => (
          <div key={group ?? gi} className="space-y-1">
            {group && <p className="section-label px-3 pb-1">{group}</p>}
            {list.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.key} href={item.href} className={rowCls(item.active)} aria-current={item.active ? "page" : undefined}>
                  <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden /> {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      {/* Account group — separated from the product nav by a hairline + 16px. Settings is navigation (hover → ink); Sign out
          is the exit: medium weight (quieter than the semibold rows), an 8px gap so it isn't hit reaching for Settings, red tint on hover. */}
      <div className="mt-auto pt-4 border-t border-jh-line space-y-1" aria-label="Account">
        <Link href={settingsHref} className={rowCls(settingsActive)} aria-current={settingsActive ? "page" : undefined}>
          <Settings className="h-5 w-5" strokeWidth={1.5} aria-hidden /> {settingsLabel}
        </Link>
        <button type="button" onClick={onSignOut} disabled={signingOut}
          className="!mt-2 flex items-center gap-3 rounded-sm px-3 min-h-[36px] font-display font-medium text-sm text-jh-mute hover:bg-jh-red-soft/60 hover:text-jh-red transition-colors duration-200 ease-out disabled:opacity-50 disabled:hover:bg-transparent w-full text-left">
          <LogOut className="h-5 w-5" strokeWidth={1.5} aria-hidden /> <span aria-live="polite">{signingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </div>
    </aside>
  );
}

"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { LogOut, Settings, UserRound } from "lucide-react";
import type { TabItem } from "./MobileChrome";

// Desktop shell chrome — the left sidebar — shared by the live app (AppShell) and
// the admin's 1280×800 preview so the preview is the real chrome, not a mock.
// Widths / paddings are mirrored in COACHING_DESKTOP (lib/coaching-screen.ts).
export const DESKTOP_SIDEBAR_WIDTH = 232;

// One row recipe for every sidebar link (primary tabs + Settings) so they can't
// drift apart: 8px radius, 44px tall, active = red text + icon on the red tint.
const rowCls = (active?: boolean) =>
  `flex items-center gap-3 rounded-sm px-3 min-h-[44px] font-display font-semibold text-sm w-full text-left transition-colors duration-200 ease-out ${active ? "bg-jh-red-soft text-jh-red" : "text-jh-mute hover:bg-jh-mist hover:text-jh-ink"}`;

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

export function DesktopSidebar({
  items, onSignOut, signingOut = false, position = "fixed", footer, brand,
  profileHref = null, profileActive = false, settingsHref = "/settings", settingsActive = false,
}: {
  items: TabItem[]; onSignOut?: () => void; signingOut?: boolean; position?: "fixed" | "static"; footer?: ReactNode; brand?: ReactNode;
  /** A Profile row above Settings; none by default — the profile lives under Settings (2026-11-07). */
  profileHref?: string | null; profileActive?: boolean; settingsHref?: string; settingsActive?: boolean;
}) {
  const fixed = position === "fixed";
  const profileInner = <><UserRound className="h-5 w-5" strokeWidth={1.5} aria-hidden /> Profile</>;
  const settingsInner = <><Settings className="h-5 w-5" strokeWidth={1.5} aria-hidden /> Settings</>;
  return (
    <aside
      className={`${fixed ? "fixed inset-y-0" : "h-full"} flex flex-col bg-white border-r border-jh-line p-4`}
      style={{ width: DESKTOP_SIDEBAR_WIDTH }}
      aria-label="Sidebar"
    >
      {/* Logo section — the live app passes a portal switcher (Compass ⇄ CareerOps); previews get the static brand. */}
      <div className="mb-8 px-2 pt-1">
        {brand ?? (
          <div className="flex items-center gap-2">
            <Image src="/logo-hand.png" alt="JobHackers" width={28} height={28} />
            <span className="font-display font-bold text-jh-ink">JobHackers</span>
          </div>
        )}
      </div>
      {/* Grouped rows (JobHacking: JobHacker Compass · Artefacts) read as the section rails do — a
          `.section-label` heading over its rows, 16px between groups, 4px within. */}
      <nav className="flex-1 space-y-4" aria-label="Primary">
        {groupTabs(items).map(({ group, items: list }, gi) => (
          <div key={group ?? gi} className="space-y-1">
            {group && <p className="section-label px-3 pb-1">{group}</p>}
            {list.map((item) => {
              const Icon = item.icon;
              const cls = rowCls(item.active);
              const inner = <><Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden /> {item.label}</>;
              return fixed
                ? <Link key={item.key} href={item.href} className={cls} aria-current={item.active ? "page" : undefined}>{inner}</Link>
                : <span key={item.key} className={cls} aria-current={item.active ? "page" : undefined}>{inner}</span>;
            })}
          </div>
        ))}
      </nav>
      {/* Account group — separated from the product nav by a hairline + 16px, not a box.
          Settings (who I am, what the agents work from) is navigation (hover → ink);
          Sign out is the exit (hover → red). */}
      <div className="mt-auto pt-4 border-t border-jh-line space-y-1" aria-label="Account">
        {footer}
        {profileHref !== null && (fixed
          ? <Link href={profileHref} className={rowCls(profileActive)} aria-current={profileActive ? "page" : undefined}>{profileInner}</Link>
          : <span className={rowCls(profileActive)} aria-current={profileActive ? "page" : undefined}>{profileInner}</span>)}
        {fixed
          ? <Link href={settingsHref} className={rowCls(settingsActive)} aria-current={settingsActive ? "page" : undefined}>{settingsInner}</Link>
          : <span className={rowCls(settingsActive)} aria-current={settingsActive ? "page" : undefined}>{settingsInner}</span>}
        <button type="button" onClick={onSignOut} disabled={signingOut || !onSignOut} tabIndex={onSignOut ? undefined : -1}
          className="flex items-center gap-3 rounded-sm px-3 min-h-[44px] font-display font-semibold text-sm text-jh-mute hover:text-jh-red transition-colors duration-200 ease-out disabled:opacity-50 w-full text-left">
          <LogOut className="h-5 w-5" strokeWidth={1.5} aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </aside>
  );
}

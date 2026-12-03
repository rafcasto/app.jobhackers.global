"use client";

import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { LogOut, Settings, UserRound, Signal, Wifi, BatteryFull, type LucideProps } from "lucide-react";

// The mobile shell pieces (top header + bottom tab bar), shared by the live app
// (AppShell) and the admin's 390×844 preview so the preview is the real chrome,
// not a mock. Heights are fixed — the Coaching screen's no-scroll layout depends
// on them (see COACHING_VIEWPORT in lib/coaching-screen.ts).
export const MOBILE_HEADER_HEIGHT = 56;
export const MOBILE_TABBAR_HEIGHT = 58;

export interface TabItem {
  key: string;
  label: string;
  icon: ComponentType<LucideProps>;
  href: string;
  active?: boolean;
  /** The sidebar heading this row sits under (JobHacking: JobHacker Compass · Artefacts). The bottom bar ignores it. */
  group?: string;
}

export function MobileHeader({
  onSignOut, signingOut = false, position = "sticky", brand, extra, profileHref = null, profileActive = false, settingsHref = "/settings", settingsActive = false,
}: { onSignOut?: () => void; signingOut?: boolean; position?: "sticky" | "static"; brand?: ReactNode; extra?: ReactNode; profileHref?: string | null; profileActive?: boolean; settingsHref?: string; settingsActive?: boolean }) {
  const live = position === "sticky";
  // Right slot: icon-only 44×44 targets (Settings · Sign out; a Profile one only when asked for).
  // Icon-only because with text labels the cluster would fight the brand on a 390px screen.
  const iconCls = (active: boolean) => `flex items-center justify-center h-11 w-11 rounded-sm transition-colors duration-200 ease-out ${active ? "text-jh-red" : "text-jh-mute hover:text-jh-ink"}`;
  const profileCls = iconCls(profileActive);
  const settingsCls = iconCls(settingsActive);
  const profileIcon = <UserRound className="h-5 w-5" strokeWidth={1.5} aria-hidden />;
  const settingsIcon = <Settings className="h-5 w-5" strokeWidth={1.5} aria-hidden />;
  return (
    <header className={`${live ? "sticky top-0 z-40" : ""} flex items-center justify-between h-14 pl-4 pr-2 bg-white border-b border-jh-line`}>
      {brand ?? (
        <div className="flex items-center gap-2">
          <Image src="/logo-hand.png" alt="JobHackers" width={26} height={26} />
          <span className="font-display font-bold text-jh-ink text-sm">JobHackers</span>
        </div>
      )}
      <div className="flex items-center gap-1" aria-label="Account">
        {extra}
        {profileHref !== null && (live
          ? <Link href={profileHref} aria-label="Profile" aria-current={profileActive ? "page" : undefined} className={profileCls}>{profileIcon}</Link>
          : <span aria-label="Profile" role="img" className={profileCls}>{profileIcon}</span>)}
        {live
          ? <Link href={settingsHref} aria-label="Settings" aria-current={settingsActive ? "page" : undefined} className={settingsCls}>{settingsIcon}</Link>
          : <span aria-label="Settings" role="img" className={settingsCls}>{settingsIcon}</span>}
        <button type="button" onClick={onSignOut} disabled={signingOut || !onSignOut} tabIndex={onSignOut ? undefined : -1}
          aria-label={signingOut ? "Signing out…" : "Sign out"}
          className="flex items-center justify-center h-11 w-11 rounded-sm text-jh-mute hover:text-jh-red transition-colors duration-200 ease-out disabled:opacity-50">
          <LogOut className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        </button>
      </div>
    </header>
  );
}

// Bottom tabs: icon-over-label, ≥44px hit target, active tab in red.
// `position: "fixed"` is the live app; "static" renders inert tabs for previews.
export function BottomTabBar({ items, position = "fixed" }: { items: TabItem[]; position?: "fixed" | "static" }) {
  const fixed = position === "fixed";
  return (
    <nav
      className={`${fixed ? "fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)]" : ""} bg-white border-t border-jh-line flex`}
      style={{ height: fixed ? `calc(${MOBILE_TABBAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))` : MOBILE_TABBAR_HEIGHT }}
      aria-label="Primary"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const cls = `flex-1 flex flex-col items-center justify-center gap-1 min-h-[44px] py-2 text-[11px] font-display font-semibold transition-colors duration-200 ease-out ${item.active ? "text-jh-red" : "text-jh-mute hover:text-jh-ink"}`;
        const inner = <><Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden /> {item.label}</>;
        return fixed
          ? <Link key={item.key} href={item.href} className={cls} aria-current={item.active ? "page" : undefined}>{inner}</Link>
          : <span key={item.key} className={cls} aria-current={item.active ? "page" : undefined}>{inner}</span>;
      })}
    </nav>
  );
}

// iOS-style status bar for the admin preview only (the real one is the device's).
export function PreviewStatusBar() {
  return (
    <div className="flex items-center justify-between h-11 px-5 bg-white text-jh-ink" aria-hidden>
      <span className="font-display font-semibold text-[15px]">9:41</span>
      <span className="flex items-center gap-1.5">
        <Signal className="h-4 w-4" strokeWidth={1.5} />
        <Wifi className="h-4 w-4" strokeWidth={1.5} />
        <BatteryFull className="h-4 w-4" strokeWidth={1.5} />
      </span>
    </div>
  );
}

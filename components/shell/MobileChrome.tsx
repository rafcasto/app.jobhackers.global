"use client";

import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { LogOut, Settings, type LucideProps } from "lucide-react";
import { useSay } from "@/components/text/TextProvider";

// The mobile shell pieces: top header + bottom tab bar.
export const MOBILE_HEADER_HEIGHT = 56;
export const MOBILE_TABBAR_HEIGHT = 58;

export interface TabItem {
  key: string;
  label: string;
  icon: ComponentType<LucideProps>;
  href: string;
  active?: boolean;
  /** The sidebar heading this row sits under. The bottom bar ignores it. */
  group?: string;
  /** Bottom bar only: a button that runs this instead of a link (Add a job opens its chooser). */
  onSelect?: () => void;
}

export function MobileHeader({ onSignOut, signingOut = false, brand, bell, settingsHref = "/settings", settingsActive = false }: {
  onSignOut: () => void; signingOut?: boolean; brand: ReactNode; settingsHref?: string; settingsActive?: boolean;
  /** The notification bell, first in the right slot. */
  bell?: ReactNode;
}) {
  const say = useSay();
  // Right slot: icon-only 44×44 targets — with text labels the cluster would fight the brand on a 390px screen.
  const iconCls = (active: boolean) => `flex items-center justify-center h-11 w-11 rounded-sm transition-colors duration-200 ease-out ${active ? "text-jh-red" : "text-jh-mute hover:text-jh-ink"}`;
  return (
    <header className="sticky top-0 z-40 flex items-center justify-between h-14 pl-4 pr-2 bg-white border-b border-jh-line">
      {brand}
      {/* 12px between the two so a thumb aimed at Settings doesn't sign out. */}
      <div className="flex items-center gap-3" aria-label="Account">
        {bell}
        <Link href={settingsHref} aria-label={say("menu.settings", "Settings")} aria-current={settingsActive ? "page" : undefined} className={iconCls(settingsActive)}>
          <Settings className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        </Link>
        <button type="button" onClick={onSignOut} disabled={signingOut} aria-label={signingOut ? "Signing out…" : say("menu.sign-out", "Sign out")}
          className="flex items-center justify-center h-11 w-11 rounded-sm text-jh-mute hover:bg-jh-red-soft/60 hover:text-jh-red transition-colors duration-200 ease-out disabled:opacity-50 disabled:hover:bg-transparent">
          <LogOut className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        </button>
        <span className="sr-only" aria-live="polite">{signingOut ? "Signing out…" : ""}</span>
      </div>
    </header>
  );
}

// Bottom tabs: icon-over-label, ≥44px hit target, active tab in red.
export function BottomTabBar({ items }: { items: TabItem[] }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] bg-white border-t border-jh-line flex"
      style={{ height: `calc(${MOBILE_TABBAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))` }} aria-label="Primary">
      {items.map((item) => {
        const Icon = item.icon;
        if (item.onSelect) return (
          <button key={item.key} type="button" onClick={item.onSelect} aria-haspopup="dialog"
            className={`flex-1 flex flex-col items-center justify-center gap-1 min-h-[44px] py-2 text-xs font-display font-semibold transition-colors duration-200 ease-out ${item.active ? "text-jh-red" : "text-jh-mute hover:text-jh-ink"}`}>
            <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden /> {item.label}
          </button>
        );
        return (
          <Link key={item.key} href={item.href} aria-current={item.active ? "page" : undefined}
            className={`flex-1 flex flex-col items-center justify-center gap-1 min-h-[44px] py-2 text-xs font-display font-semibold transition-colors duration-200 ease-out ${item.active ? "text-jh-red" : "text-jh-mute hover:text-jh-ink"}`}>
            <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden /> {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

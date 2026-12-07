"use client";

import { useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { DesktopSidebar } from "@/components/shell/DesktopChrome";
import { BottomTabBar, MobileHeader } from "@/components/shell/MobileChrome";
import { SETTINGS_HREF, sidebarItems, tabItems } from "@/lib/nav";
import CommandPalette from "@/components/shell/CommandPalette";
import FirstScoreView from "@/components/shell/FirstScoreView";

// The one shell: 232px sidebar on desktop, header + four tabs on a phone. Navigation is flat; only the
// content card and the sheet float. No assistant panel — every AI step is a named mode on the page it belongs to.
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { signOut, isAdmin } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const settingsActive = pathname.startsWith(SETTINGS_HREF);

  // The palette's pages: every sidebar destination, then Config.
  const items = sidebarItems(pathname, isAdmin);
  const pages = useMemo(() => [...sidebarItems("", isAdmin).map((i) => ({ href: i.href, label: i.label })), { href: SETTINGS_HREF, label: "Config" }], [isAdmin]);

  async function onSignOut() { setSigningOut(true); try { await signOut(); } finally { setSigningOut(false); } }

  const brand = (
    <Link href="/today" className="flex items-center gap-2 rounded-sm" aria-label="JobHackers — Today">
      <Image src="/logo-hand.png" alt="" width={28} height={28} aria-hidden />
      <span className="font-display font-bold text-jh-ink">JobHackers</span>
    </Link>
  );

  return (
    <div className="min-h-screen bg-jh-paper">
      <div className="hidden md:block">
        <DesktopSidebar items={items} search={<CommandPalette pages={pages} />} onSignOut={onSignOut} signingOut={signingOut} brand={brand} settingsHref={SETTINGS_HREF} settingsActive={settingsActive} />
      </div>
      <div className="md:hidden">
        <MobileHeader onSignOut={onSignOut} signingOut={signingOut} brand={brand} settingsHref={SETTINGS_HREF} settingsActive={settingsActive} />
      </div>

      <main className="md:pl-[232px]">
        <div className="mx-auto max-w-[1200px] px-5 py-6 pb-28 md:px-12 md:py-11 md:pb-11">{children}</div>
      </main>

      <div className="md:hidden"><BottomTabBar items={tabItems(pathname)} /></div>
      <FirstScoreView />
    </div>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { DesktopSidebar } from "@/components/shell/DesktopChrome";
import { BottomTabBar, MobileHeader } from "@/components/shell/MobileChrome";
import CoachDock from "@/components/coach/CoachDock";
import { SETTINGS_HREF, sidebarItems, tabItems } from "@/lib/nav";

// The one shell: 232px sidebar on desktop, header + four tabs on a phone, the coach
// docked on the right. Navigation is flat; only the content card and the sheet float.
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { signOut, isAdmin } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const settingsActive = pathname.startsWith(SETTINGS_HREF);

  async function onSignOut() { setSigningOut(true); try { await signOut(); } finally { setSigningOut(false); } }

  const brand = (
    <Link href="/today" className="flex items-center gap-2 rounded-sm" aria-label="JobHackers — Today">
      <Image src="/logo-hand.png" alt="" width={28} height={28} aria-hidden />
      <span className="font-display font-bold text-jh-ink">JobHackers</span>
    </Link>
  );

  const coachRow = (
    <button type="button" onClick={() => setCoachOpen(true)} aria-pressed={coachOpen}
      className={`flex w-full items-center gap-3 rounded-sm px-3 min-h-[44px] text-left font-display font-semibold text-sm transition-colors duration-200 ease-out ${coachOpen ? "bg-jh-mist text-jh-ink" : "text-jh-mute hover:bg-jh-mist hover:text-jh-ink"}`}>
      <MessageSquare className="h-5 w-5" strokeWidth={1.5} aria-hidden /> Coach
    </button>
  );

  return (
    <div className="min-h-screen bg-jh-paper">
      <div className="hidden md:block">
        <DesktopSidebar items={sidebarItems(pathname, isAdmin)} onSignOut={onSignOut} signingOut={signingOut} brand={brand} settingsHref={SETTINGS_HREF} settingsActive={settingsActive} footer={coachRow} />
      </div>
      <div className="md:hidden">
        <MobileHeader onSignOut={onSignOut} signingOut={signingOut} brand={brand} settingsHref={SETTINGS_HREF} settingsActive={settingsActive}
          extra={<button type="button" onClick={() => setCoachOpen(true)} aria-label="Open your coach" aria-pressed={coachOpen} className={`flex h-11 w-11 items-center justify-center rounded-sm transition-colors duration-200 ease-out ${coachOpen ? "text-jh-ink" : "text-jh-mute hover:text-jh-ink"}`}><MessageSquare className="h-5 w-5" strokeWidth={1.5} aria-hidden /></button>} />
      </div>

      <main className="md:pl-[232px]">
        <div className="mx-auto max-w-[1200px] px-5 py-6 pb-28 md:px-12 md:py-11 md:pb-11">{children}</div>
      </main>

      <div className="md:hidden"><BottomTabBar items={tabItems(pathname)} /></div>

      {coachOpen && <CoachDock onClose={() => setCoachOpen(false)} />}
    </div>
  );
}

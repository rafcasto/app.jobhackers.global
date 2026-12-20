"use client";

import { useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { DesktopSidebar } from "@/components/shell/DesktopChrome";
import { BottomTabBar, MobileHeader } from "@/components/shell/MobileChrome";
import { Plus } from "lucide-react";
import { ADD_JOB_LABEL, SETTINGS_HREF, SETTINGS_LABEL, WORKSPACE_HREF, allPages, isActiveHref, sidebarItems, tabItems } from "@/lib/nav";
import SectionTabs from "@/components/shell/SectionTabs";
import AddJobChooser from "@/components/shell/AddJobChooser";
import { openAddJob, useAddJobChooser } from "@/lib/shell/addJob";
import CommandPalette from "@/components/shell/CommandPalette";
import FirstScoreView from "@/components/shell/FirstScoreView";
import NotificationBell from "@/components/shell/NotificationBell";

// The one shell: 240px sidebar on desktop, header + five tabs on a phone. Navigation is flat; only the
// content card and the sheet float. No assistant panel — every AI step is a named mode on the page it belongs to.
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { signOut, isAdmin } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const settingsActive = pathname.startsWith(SETTINGS_HREF);

  // The palette's pages: every page by its own name (incl. the ones a section groups), Add a job, then Settings.
  const items = sidebarItems(pathname, isAdmin);
  const pages = useMemo(() => allPages(isAdmin), [isAdmin]);
  const addActive = isActiveHref(WORKSPACE_HREF, pathname);
  const [adding, setAdding] = useAddJobChooser();
  // The phone's middle tab opens the same chooser instead of a page.
  const tabs = tabItems(pathname).map((t) => (t.key === "add" ? { ...t, onSelect: openAddJob } : t));

  async function onSignOut() { setSigningOut(true); try { await signOut(); } finally { setSigningOut(false); } }

  const brand = (
    <Link href="/today" className="flex items-center gap-2 rounded-sm" aria-label="JobHackers — Today">
      <Image src="/logo-hand.png" alt="" width={28} height={28} aria-hidden />
      <span className="font-display text-base font-bold text-jh-ink">JobHackers</span>
    </Link>
  );

  return (
    <div className="min-h-screen bg-jh-paper">
      <div className="hidden md:block">
        <DesktopSidebar items={items} bell={<NotificationBell placement="sidebar" className="h-8 w-8" />} search={<CommandPalette pages={pages} />} onSignOut={onSignOut} signingOut={signingOut} brand={brand} settingsHref={SETTINGS_HREF} settingsActive={settingsActive} settingsLabel={SETTINGS_LABEL}
          action={<button type="button" onClick={openAddJob} aria-haspopup="dialog" aria-current={addActive ? "page" : undefined}
            className="flex min-h-[32px] w-full items-center justify-center gap-2 rounded-sm bg-jh-ink px-3 font-display text-xs font-semibold text-white transition-colors duration-200 ease-out hover:bg-jh-body">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden /> {ADD_JOB_LABEL}</button>} />
      </div>
      <div className="md:hidden">
        <MobileHeader bell={<NotificationBell placement="header" className="h-11 w-11" />} onSignOut={onSignOut} signingOut={signingOut} brand={brand} settingsHref={SETTINGS_HREF} settingsActive={settingsActive} />
      </div>

      <main className="md:pl-[240px]">
        <div className="mx-auto max-w-[1200px] px-5 py-6 pb-28 md:px-8 md:py-8 md:pb-8"><SectionTabs />{children}</div>
      </main>

      <div className="md:hidden"><BottomTabBar items={tabs} /></div>
      {adding && <AddJobChooser onClose={() => setAdding(false)} />}
      <FirstScoreView />
    </div>
  );
}

"use client";

import { useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { DesktopSidebar } from "@/components/shell/DesktopChrome";
import { BottomTabBar, MobileHeader } from "@/components/shell/MobileChrome";
import { PencilLine } from "lucide-react";
import { ADD_JOB_LABEL, EDITOR_HREF, SETTINGS_HREF, SETTINGS_LABEL, WORKSPACE_HREF, allPages, isActiveHref, sidebarItems, tabItems } from "@/lib/nav";
import SidebarAction from "@/components/shell/SidebarAction";
import { usePublishedSay, useSay } from "@/components/text/TextProvider";
import { setEditMode, useEditMode } from "@/lib/shell/editMode";
import { sayPhone, sayRows } from "@/lib/text/menu";
import SectionTabs from "@/components/shell/SectionTabs";
import AddJobChooser from "@/components/shell/AddJobChooser";
import { openAddJob, useAddJobChooser } from "@/lib/shell/addJob";
import CommandPalette from "@/components/shell/CommandPalette";
import FirstScoreView from "@/components/shell/FirstScoreView";
import NotificationBell from "@/components/shell/NotificationBell";

// Fetched only when an editor starts editing text in place.
const InPlaceEditor = dynamic(() => import("@/components/editor/InPlaceEditor"), { ssr: false });

// The one shell: 240px sidebar on desktop, header + five tabs on a phone. Navigation is flat; only the
// content card and the sheet float. No assistant panel — every AI step is a named mode on the page it belongs to.
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { signOut, isAdmin, isEditor } = useAuth();
  const say = useSay(), published = usePublishedSay();
  // The Editor page edits the same text its own way, so there are no pencils on it.
  const editing = useEditMode() && isEditor && !isActiveHref(EDITOR_HREF, pathname);
  const [signingOut, setSigningOut] = useState(false);
  const settingsActive = pathname.startsWith(SETTINGS_HREF);

  // The palette's pages: every page by its own name (incl. the ones a section groups), Add a job, then Settings.
  const items = sayRows(sidebarItems(pathname, isAdmin, isEditor), say);
  const pages = useMemo(() => allPages(isAdmin, isEditor, published), [isAdmin, isEditor, published]);
  const addActive = isActiveHref(WORKSPACE_HREF, pathname);
  const [adding, setAdding] = useAddJobChooser();
  // The phone's middle tab opens the same chooser instead of a page.
  const tabs = sayPhone(tabItems(pathname), say).map((t) => (t.key === "add" ? { ...t, onSelect: openAddJob } : t));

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
        <DesktopSidebar items={items} bell={<NotificationBell placement="sidebar" className="h-8 w-8" />} search={<CommandPalette pages={pages} />} onSignOut={onSignOut} signingOut={signingOut} brand={brand} settingsHref={SETTINGS_HREF} settingsActive={settingsActive} settingsLabel={say("menu.settings", SETTINGS_LABEL)}
          staff={isEditor && !editing && !isActiveHref(EDITOR_HREF, pathname) ? <button type="button" onClick={() => setEditMode(true)} className="mb-3 flex min-h-[32px] w-full items-center gap-2 rounded-sm border border-jh-line px-2 font-display text-sm font-medium text-jh-body transition-colors duration-200 ease-out hover:bg-jh-mist hover:text-jh-ink"><PencilLine className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Edit text here</button> : undefined}
          action={<SidebarAction label={say("menu.add-job", ADD_JOB_LABEL)} onClick={openAddJob} current={addActive} />} />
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
      {editing && <InPlaceEditor onDone={() => setEditMode(false)} />}
    </div>
  );
}

import { BarChart3, CalendarClock, Compass, FilePlus, Files, FolderOpen, Inbox, LayoutDashboard, ListChecks, Send, Shield, UserRound, Wrench } from "lucide-react";
import type { TabItem } from "@/components/shell/MobileChrome";
import { PAGES } from "@/lib/compass/sections";

// The shell's one menu, named as career-ops' web UI (web/src/lib/nav-items.ts): Today, then the search
// (Explore · Pipeline · Follow-ups · Portals · Analytics), then your profile and materials.
export const SETTINGS_HREF = "/settings";
export const TODAY_HREF = "/today";
export const EXPLORE_HREF = "/explore";
export const PIPELINE_HREF = "/pipeline";
export const FOLLOWUPS_HREF = "/followups";
export const ANALYTICS_HREF = "/analytics";
export const ADMIN_HREF = "/admin";
/** Intake: your documents become proposals for the Profile, CV and Story bank (career-ops' intake mode). */
export const INTAKE_HREF = "/intake";
/** career-ops' web Documents (generated CVs, cover letters) and Preparation (/output: every saved draft as a file). */
export const DOCUMENTS_HREF = "/documents";
export const PREPARATION_HREF = "/preparation";

const page = (key: string) => PAGES.find((p) => p.key === key)!;

export const SEARCH = [
  { key: "explore", label: "Explore", href: EXPLORE_HREF, icon: Compass },
  { key: "scheduled-scans", label: "Scheduled scans", href: "/scheduled-scans", icon: CalendarClock },
  { key: "pipeline", label: "Pipeline", href: PIPELINE_HREF, icon: ListChecks },
  { key: "workspace", label: "New application", href: "/workspace", icon: FilePlus },
  { key: "followups", label: "Follow-ups", href: FOLLOWUPS_HREF, icon: Send },
  { key: "portals", label: page("companies").label, href: page("companies").href, icon: page("companies").icon },
  { key: "analytics", label: "Analytics", href: ANALYTICS_HREF, icon: BarChart3 },
] as const;

const active = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);

export function sidebarItems(pathname: string, isAdmin = false): TabItem[] {
  const you = PAGES.filter((p) => p.group === "profile" || p.group === "materials");
  return [
    { key: "today", label: "Today", href: TODAY_HREF, icon: LayoutDashboard, active: active(TODAY_HREF, pathname) },
    ...SEARCH.map((p) => ({ key: p.key, label: p.label, href: p.href, icon: p.icon, group: "Search", active: active(p.href, pathname) })),
    // Two headings instead of one eight-row "Profile": who you are (Narrative, Targets), then what you send out.
    ...you.map((p) => ({ key: p.key, label: p.navLabel ?? p.label, href: p.href, icon: p.icon, group: p.group === "profile" ? "Profile" : "Materials", active: active(p.href, pathname) })),
    { key: "documents", label: "Documents", href: DOCUMENTS_HREF, icon: Files, group: "Materials", active: active(DOCUMENTS_HREF, pathname) },
    { key: "preparation", label: "Preparation", href: PREPARATION_HREF, icon: FolderOpen, group: "Materials", active: active(PREPARATION_HREF, pathname) },
    { key: "intake", label: "Intake", href: INTAKE_HREF, icon: Inbox, group: "Materials", active: active(INTAKE_HREF, pathname) },
    { key: "tools", label: "Career tools", href: "/tools", icon: Wrench, group: "Materials", active: active("/tools", pathname) },
    ...(isAdmin ? [{ key: "admin", label: "Admin", href: ADMIN_HREF, icon: Shield, group: "Admin", active: active(ADMIN_HREF, pathname) }] : []),
  ];
}

/** Four tabs on a phone — Today · Explore · Pipeline · Profile. */
export function tabItems(pathname: string): TabItem[] {
  const inProfile = ["/profile", "/cv", "/story-bank", "/linkedin", DOCUMENTS_HREF, PREPARATION_HREF, INTAKE_HREF, "/tools"].some((h) => active(h, pathname));
  const inPipeline = [PIPELINE_HREF, FOLLOWUPS_HREF, ANALYTICS_HREF, "/portals"].some((h) => active(h, pathname));
  return [
    { key: "today", label: "Today", href: TODAY_HREF, icon: LayoutDashboard, active: active(TODAY_HREF, pathname) },
    { key: "explore", label: "Explore", href: EXPLORE_HREF, icon: Compass, active: active(EXPLORE_HREF, pathname) },
    { key: "pipeline", label: "Pipeline", href: PIPELINE_HREF, icon: ListChecks, active: inPipeline },
    { key: "profile", label: "Profile", href: "/profile/narrative", icon: UserRound, active: inProfile },
  ];
}

import { Archive, BarChart3, Compass, Inbox, Kanban, MessageSquare, Shield, Sun } from "lucide-react";
import type { TabItem } from "@/components/shell/MobileChrome";
import { PAGES } from "@/lib/compass/sections";

// The shell's one menu (docs/UX_RECOMMENDATION.md §2): Today, then three groups.
export const SETTINGS_HREF = "/settings";

export const PIPELINE = [
  { key: "messaging", label: "Messaging", href: "/pipeline/messaging", icon: MessageSquare },
  { key: "tracker", label: "Tracker", href: "/pipeline/tracker", icon: Kanban },
  { key: "dashboard", label: "Dashboard", href: "/pipeline/dashboard", icon: BarChart3 },
] as const;

const active = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);

export const ADMIN_HREF = "/admin";
/** Intake: the member's documents become proposals for the Compass and Artefacts (career-ops' intake mode). */
export const INTAKE_HREF = "/intake";

export function sidebarItems(pathname: string, isAdmin = false): TabItem[] {
  return [
    { key: "today", label: "Today", href: "/today", icon: Sun, active: active("/today", pathname) },
    { key: "intake", label: "Intake", href: INTAKE_HREF, icon: Inbox, group: "JobHacker Compass", active: active(INTAKE_HREF, pathname) },
    ...PAGES.filter((p) => p.group === "compass").map((p) => ({ key: p.key, label: p.navLabel ?? p.label, href: p.href, icon: p.icon, group: "JobHacker Compass", active: active(p.href, pathname) })),
    ...PAGES.filter((p) => p.group === "artefacts").map((p) => ({ key: p.key, label: p.navLabel ?? p.label, href: p.href, icon: p.icon, group: "Artefacts", active: active(p.href, pathname) })),
    ...PIPELINE.map((p) => ({ key: p.key, label: p.label, href: p.href, icon: p.icon, group: "Pipeline", active: active(p.href, pathname) })),
    ...(isAdmin ? [{ key: "admin", label: "Members", href: ADMIN_HREF, icon: Shield, group: "Admin", active: active(ADMIN_HREF, pathname) }] : []),
  ];
}

/** Four tabs on a phone — Today · Compass · Pipeline · Artefacts. */
export function tabItems(pathname: string): TabItem[] {
  return [
    { key: "today", label: "Today", href: "/today", icon: Sun, active: active("/today", pathname) },
    { key: "compass", label: "Compass", href: "/compass/narrative", icon: Compass, active: active("/compass", pathname) },
    { key: "pipeline", label: "Pipeline", href: "/pipeline/tracker", icon: Kanban, active: active("/pipeline", pathname) },
    { key: "artefacts", label: "Artefacts", href: "/artefacts/story-bank", icon: Archive, active: active("/artefacts", pathname) },
  ];
}

/** The coach's page key for a pathname — which section of the member's data it should hold. */
export function coachPageOf(pathname: string): string {
  const seg = pathname.split("/").filter(Boolean);
  if (seg[0] === "compass" || seg[0] === "artefacts") return seg[1] ?? seg[0];
  if (seg[0] === "pipeline") return seg[1] ?? "tracker";
  return seg[0] ?? "today";
}

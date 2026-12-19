import { BarChart3, Inbox, LayoutDashboard, ListChecks, Plus, Search, Send, Shield, UserRound, Wrench, type LucideProps } from "lucide-react";
import type { ComponentType } from "react";
import type { TabItem } from "@/components/shell/MobileChrome";
import { ARTEFACTS_ICON, PAGES } from "@/lib/compass/sections";

// The shell's one menu, grouped by what the member is doing: Today, then Find & apply (find jobs → pipeline →
// follow-ups → analytics), then You (who you are and what you send out). Pages that do the same job share one row
// and switch with section tabs above the page (True North = Narrative · Targets · Target companies · Import; Artefacts = CV · Article digest · Import).
// True North is the row once called Profile: its URLs (/profile/…, /intake) and stored keys are unchanged.
// Story bank is reached from each application's Interview section (still one bank, shared by every application); LinkedIn,
// Documents and Preparation are off the menu but their URLs still work (intake links, Preparation files on an application).
// Portals and Scheduled scans live in Target companies now; their old URLs redirect there.
export const SETTINGS_HREF = "/settings";
export const SETTINGS_LABEL = "Settings";
export const TODAY_HREF = "/today";
export const EXPLORE_HREF = "/explore";
export const PIPELINE_HREF = "/pipeline";
export const FOLLOWUPS_HREF = "/followups";
export const ANALYTICS_HREF = "/analytics";
export const ADMIN_HREF = "/admin";
/** New application (career-ops' web workspace) — the sidebar's "Add a job" button and the phone's middle tab. */
export const WORKSPACE_HREF = "/workspace";
export const ADD_JOB_LABEL = "Add a job";
/** True North › Import: profile.yml, _profile.md and portals.yml become proposals for Narrative, Targets and Target companies. */
export const INTAKE_HREF = "/intake";
/** Artefacts › Import: cv.md, article-digest.md and any other document (a CV, LinkedIn export, diploma…) — career-ops' intake mode. */
export const ARTEFACTS_IMPORT_HREF = "/artefacts/import";
/** The sidebar row once called Profile. */
export const TRUE_NORTH_LABEL = "True North";
/** career-ops' web Documents (generated CVs, cover letters) and Preparation (/output: every saved draft as a file). */
export const DOCUMENTS_HREF = "/documents";
export const PREPARATION_HREF = "/preparation";
/** Story bank: off the Artefacts tabs, opened from an application's Interview section. One bank for every application. */
export const STORY_BANK_HREF = "/story-bank";
/** Pages off the menu whose URLs still work: kept in their old row so the row lights up on them. */
const HIDDEN_ARTEFACTS = ["/linkedin", DOCUMENTS_HREF, PREPARATION_HREF];
/** Your source documents, one row: CV, Article digest and their Import. */
export const ARTEFACTS_LABEL = "Artefacts";

type Icon = ComponentType<LucideProps>;
const page = (key: string) => PAGES.find((p) => p.key === key)!;

/** One page inside a section: a section tab, and a command-palette destination. `groupStart`: a thin divider before it. */
export interface NavTab { key: string; label: string; href: string; icon: Icon; groupStart?: boolean }
/** One sidebar row. `tabs` (2+) are the pages it groups; the row is active on any of them. */
export interface NavSection { key: string; label: string; href: string; icon: Icon; group?: string; tabs?: NavTab[]; also?: string[] }

const pageTab = (key: string): NavTab => { const p = page(key); return { key: p.key, label: p.navLabel ?? p.label, href: p.href, icon: p.icon }; };

export const NAV: readonly NavSection[] = [
  { key: "today", label: "Today", href: TODAY_HREF, icon: LayoutDashboard },
  { key: "find", label: "Find jobs", href: EXPLORE_HREF, icon: Search, group: "Find & apply" },
  { key: "pipeline", label: "Pipeline", href: PIPELINE_HREF, icon: ListChecks, group: "Find & apply", also: [STORY_BANK_HREF] },
  { key: "followups", label: "Follow-ups", href: FOLLOWUPS_HREF, icon: Send, group: "Find & apply" },
  { key: "analytics", label: "Analytics", href: ANALYTICS_HREF, icon: BarChart3, group: "Find & apply" },
  { key: "profile", label: TRUE_NORTH_LABEL, href: page("narrative").href, icon: UserRound, group: "You", tabs: [
    pageTab("narrative"), pageTab("true-north"), pageTab("companies"),
    { key: "intake", label: "Import", href: INTAKE_HREF, icon: Inbox },
  ], also: ["/profile", "/portals", "/scheduled-scans"] },
  // Artefacts: what you write once — your CV and the article digest behind it — and the import that brings them in.
  { key: "artefacts", label: ARTEFACTS_LABEL, href: page("master-cv").href, icon: ARTEFACTS_ICON, group: "You", tabs: [
    pageTab("master-cv"), pageTab("article-digest"),
    { key: "artefacts-import", label: "Import", href: ARTEFACTS_IMPORT_HREF, icon: Inbox },
  ], also: HIDDEN_ARTEFACTS },
  { key: "tools", label: "Career tools", href: "/tools", icon: Wrench, group: "You" },
];
const ADMIN: NavSection = { key: "admin", label: "Admin", href: ADMIN_HREF, icon: Shield, group: "Admin" };

export const isActiveHref = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);
const sectionHrefs = (s: NavSection) => [s.href, ...(s.tabs ?? []).map((t) => t.href), ...(s.also ?? [])];
const inSection = (s: NavSection, pathname: string) => sectionHrefs(s).some((h) => isActiveHref(h, pathname));

export function sidebarItems(pathname: string, isAdmin = false): TabItem[] {
  return [...NAV, ...(isAdmin ? [ADMIN] : [])].map((s) => ({ key: s.key, label: s.label, href: s.href, icon: s.icon, group: s.group, active: inSection(s, pathname) }));
}

/** The section tabs for the current page, or null when its row holds one page. */
export function sectionTabs(pathname: string): { section: NavSection; tabs: (NavTab & { active: boolean })[] } | null {
  const section = NAV.find((s) => s.tabs && s.tabs.length > 1 && inSection(s, pathname));
  if (!section?.tabs) return null;
  return { section, tabs: section.tabs.map((t) => ({ ...t, active: isActiveHref(t.href, pathname) })) };
}

/** Old page names, kept searchable in the palette after the plain-words rename. */
const FORMERLY: Record<string, string> = { narrative: "Profile", "true-north": "Profile", intake: "Intake, Profile", "artefacts-import": "Import my CV & LinkedIn", companies: "Portals, Companies & boards, Schedule & scoring", "master-cv": "CV & stories", documents: "Files", "article-digest": "Narrative" };

/** Every destination, for the command palette: each section's pages by their own names, Add a job, Admin, Settings. */
export function allPages(isAdmin = false): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [];
  for (const s of NAV) {
    if (s.tabs) out.push(...s.tabs.map((t) => ({ href: t.href, label: `${t.label === s.label ? t.label : `${t.label} · ${s.label}`}${FORMERLY[t.key] ? ` (${FORMERLY[t.key]})` : ""}` })));
    else out.push({ href: s.href, label: s.label });
  }
  out.push({ href: STORY_BANK_HREF, label: "Story bank · Interview" });
  out.push({ href: WORKSPACE_HREF, label: `${ADD_JOB_LABEL} · New application` });
  if (isAdmin) out.push({ href: ADMIN_HREF, label: "Admin" });
  out.push({ href: SETTINGS_HREF, label: SETTINGS_LABEL });
  return out;
}

/** Five tabs on a phone — Today · Find · Add a job · Pipeline · You. */
export function tabItems(pathname: string): TabItem[] {
  const sec = (k: string) => NAV.find((s) => s.key === k)!;
  const any = (...keys: string[]) => keys.some((k) => inSection(sec(k), pathname));
  return [
    { key: "today", label: "Today", href: TODAY_HREF, icon: LayoutDashboard, active: any("today") },
    { key: "find", label: "Find", href: EXPLORE_HREF, icon: Search, active: any("find") },
    { key: "add", label: "Add", href: WORKSPACE_HREF, icon: Plus, active: isActiveHref(WORKSPACE_HREF, pathname) },
    { key: "pipeline", label: "Pipeline", href: PIPELINE_HREF, icon: ListChecks, active: any("pipeline", "followups", "analytics") },
    { key: "you", label: "You", href: page("narrative").href, icon: UserRound, active: any("profile", "artefacts", "tools") },
  ];
}


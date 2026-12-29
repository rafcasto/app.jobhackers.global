import { BadgeCheck, BarChart3, Inbox, Kanban, LayoutDashboard, ListChecks, Mic, Package, PencilLine, Plus, Scale, Search, Send, Shield, UserRound, type LucideProps } from "lucide-react";
import type { ComponentType } from "react";
import type { TabItem } from "@/components/shell/MobileChrome";
import { ARTEFACTS_ICON, PAGES } from "@/lib/compass/sections";
import { rowKey, tabKey } from "@/lib/text/keys";
import { original, type Say } from "@/lib/text/types";

// The shell's one menu, grouped by the applicant flow (docs/ux/APPLICANT_FLOW_PLAN.md): Today, then Find & Apply (two rows:
// Find jobs = Triage · Evaluate, Apply = Application kit · Follow-ups, each pair switched by section tabs), Meet & convince (Interview kit → Close the deal), Funnel (Board →
// Analytics), then You (who you are and what you send out). No counts on the rows. Pages that do the same job share one row
// and switch with section tabs above the page (True North = Narrative · Targets · Target companies · Import; Artefacts = CV · Article digest · Import).
// True North is the row once called Profile: its URLs (/profile/…, /intake) and stored keys are unchanged.
// Story bank is reached from each application's Interview section (still one bank, shared by every application); LinkedIn,
// Documents and Preparation are off the menu but their URLs still work (intake links, Preparation files on an application).
// Portals and Scheduled scans live in Target companies now; their old URLs redirect there.
// Career tools (/tools) is hidden: no row, no palette entry. The page still opens by its URL.
export const SETTINGS_HREF = "/settings";
export const SETTINGS_LABEL = "Settings";
export const TODAY_HREF = "/today";
export const EXPLORE_HREF = "/explore";
export const EVALUATE_HREF = "/evaluate";
export const APPLY_HREF = "/apply";
export const INTERVIEW_HREF = "/interview";
export const CLOSE_HREF = "/close";
export const PIPELINE_HREF = "/pipeline";
export const FOLLOWUPS_HREF = "/followups";
/** The answer library: what earlier application forms were filled with. Off the menu; opened from Fill & submit. */
export const ANSWERS_HREF = "/answers";
export const ANALYTICS_HREF = "/analytics";
export const ADMIN_HREF = "/admin";
export const EDITOR_HREF = "/editor";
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

/** The flow's first group and its two rows. lib/flow/steps.ts names the same group and rows in the page crumbs. */
export const FIND_APPLY_GROUP = "Find & Apply";
export const FIND_LABEL = "Find jobs";
export const APPLY_LABEL = "Apply";

type Icon = ComponentType<LucideProps>;
const page = (key: string) => PAGES.find((p) => p.key === key)!;

/** One page inside a section: a section tab, and a command-palette destination. `groupStart`: a thin divider before it.
 *  `also`: other URLs the tab stays lit on. */
export interface NavTab { key: string; label: string; href: string; icon: Icon; groupStart?: boolean; also?: string[] }
/** One sidebar row. `tabs` (2+) are the pages it groups; the row is active on any of them. */
export interface NavSection { key: string; label: string; href: string; icon: Icon; group?: string; tabs?: NavTab[]; also?: string[] }

const pageTab = (key: string): NavTab => { const p = page(key); return { key: p.key, label: p.navLabel ?? p.label, href: p.href, icon: p.icon }; };

export const NAV: readonly NavSection[] = [
  { key: "today", label: "Today", href: TODAY_HREF, icon: LayoutDashboard },
  // Find & Apply: one group, two rows. Each row's pages switch with section tabs above the page.
  { key: "find", label: FIND_LABEL, href: EXPLORE_HREF, icon: Search, group: FIND_APPLY_GROUP, tabs: [
    { key: "triage", label: "Triage", href: EXPLORE_HREF, icon: Search, also: ["/pipeline/new"] },
    { key: "evaluate", label: "Evaluate", href: EVALUATE_HREF, icon: Scale, also: ["/pipeline/compare"] },
  ] },
  { key: "apply", label: APPLY_LABEL, href: APPLY_HREF, icon: Package, group: FIND_APPLY_GROUP, tabs: [
    { key: "kit", label: "Application kit", href: APPLY_HREF, icon: Package, also: [ANSWERS_HREF] },
    { key: "followups", label: "Follow-ups", href: FOLLOWUPS_HREF, icon: Send },
  ] },
  { key: "interview", label: "Interview kit", href: INTERVIEW_HREF, icon: Mic, group: "Meet & convince", also: [STORY_BANK_HREF] },
  { key: "close", label: "Close the deal", href: CLOSE_HREF, icon: BadgeCheck, group: "Meet & convince" },
  // Board also lights on every application page (/pipeline/{id}/…): a deeper `also` elsewhere wins (see activeRow).
  { key: "board", label: "Board", href: PIPELINE_HREF, icon: Kanban, group: "Funnel" },
  { key: "analytics", label: "Analytics", href: ANALYTICS_HREF, icon: BarChart3, group: "Funnel" },
  { key: "profile", label: TRUE_NORTH_LABEL, href: page("narrative").href, icon: UserRound, group: "You", tabs: [
    pageTab("narrative"), pageTab("true-north"), pageTab("companies"),
    { key: "intake", label: "Import", href: INTAKE_HREF, icon: Inbox },
  ], also: ["/profile", "/portals", "/scheduled-scans"] },
  // Artefacts: what you write once — your CV and the article digest behind it — and the import that brings them in.
  { key: "artefacts", label: ARTEFACTS_LABEL, href: page("master-cv").href, icon: ARTEFACTS_ICON, group: "You", tabs: [
    pageTab("master-cv"), pageTab("article-digest"),
    { key: "artefacts-import", label: "Import", href: ARTEFACTS_IMPORT_HREF, icon: Inbox },
  ], also: HIDDEN_ARTEFACTS },
];
const ADMIN: NavSection = { key: "admin", label: "Admin", href: ADMIN_HREF, icon: Shield, group: "Admin" };
/** The text editor (app/(app)/editor): editors and admins. */
const EDITOR: NavSection = { key: "editor", label: "Editor", href: EDITOR_HREF, icon: PencilLine, group: "Admin" };
const staffRows = (isAdmin: boolean, isEditor: boolean): NavSection[] => [...(isAdmin ? [ADMIN] : []), ...(isEditor ? [isAdmin ? EDITOR : { ...EDITOR, group: "Edit" }] : [])];

export const isActiveHref = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);
const tabHrefs = (t: NavTab) => [t.href, ...(t.also ?? [])];
const sectionHrefs = (s: NavSection) => [s.href, ...(s.tabs ?? []).flatMap(tabHrefs), ...(s.also ?? [])];
const inSection = (s: NavSection, pathname: string) => sectionHrefs(s).some((h) => isActiveHref(h, pathname));
/** How closely a row matches the path: its longest matching href, or -1. */
const matchDepth = (s: NavSection, pathname: string) => Math.max(-1, ...sectionHrefs(s).filter((h) => isActiveHref(h, pathname)).map((h) => h.length));
/** The one row lit for a path: the most specific match (/pipeline/new → Find jobs, /pipeline/abc → Board), first on a tie. */
function activeRow(rows: readonly NavSection[], pathname: string): string | null {
  let best: { key: string; depth: number } | null = null;
  for (const s of rows) { const d = matchDepth(s, pathname); if (d >= 0 && (!best || d > best.depth)) best = { key: s.key, depth: d }; }
  return best?.key ?? null;
}

export function sidebarItems(pathname: string, isAdmin = false, isEditor = false): TabItem[] {
  const rows = [...NAV, ...staffRows(isAdmin, isEditor)];
  const active = activeRow(rows, pathname);
  return rows.map((s) => ({ key: s.key, label: s.label, href: s.href, icon: s.icon, group: s.group, active: s.key === active }));
}

/** The section tabs for the current page, or null when its row holds one page. */
export function sectionTabs(pathname: string): { section: NavSection; tabs: (NavTab & { active: boolean })[] } | null {
  const section = NAV.find((s) => s.tabs && s.tabs.length > 1 && inSection(s, pathname));
  if (!section?.tabs) return null;
  return { section, tabs: section.tabs.map((t) => ({ ...t, active: tabHrefs(t).some((h) => isActiveHref(h, pathname)) })) };
}

/** Old page names, kept searchable in the palette after the plain-words rename. */
const FORMERLY: Record<string, string> = { board: "Pipeline", triage: "Explore, Inbox", narrative: "Profile", "true-north": "Profile", intake: "Intake, Profile", "artefacts-import": "Import my CV & LinkedIn", companies: "Portals, Companies & boards, Schedule & scoring", "master-cv": "CV & stories", documents: "Files", "article-digest": "Narrative" };

/** Every destination, for the command palette: each section's pages by their own names, Add a job, Admin, Settings.
 *  `say` gives a page its published name; its original name still finds it. */
export function allPages(isAdmin = false, isEditor = false, say: Say = original): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [];
  const found = (key: string, was: string, now: string) => { const old = [FORMERLY[key], now !== was && was].filter(Boolean).join(", "); return old ? ` (${old})` : ""; };
  for (const s of NAV) {
    const row = say(rowKey(s.key), s.label);
    if (s.tabs) out.push(...s.tabs.map((t) => { const tab = say(tabKey(t.key), t.label); return { href: t.href, label: `${tab === row ? tab : `${tab} · ${row}`}${found(t.key, t.label, tab)}` }; }));
    else out.push({ href: s.href, label: `${row}${found(s.key, s.label, row)}` });
  }
  out.push({ href: STORY_BANK_HREF, label: "Story bank · Interview" });
  out.push({ href: ANSWERS_HREF, label: "Answer library · Apply" });
  out.push({ href: WORKSPACE_HREF, label: `${say("menu.add-job", ADD_JOB_LABEL)} · New application` });
  for (const s of staffRows(isAdmin, isEditor)) out.push({ href: s.href, label: s.label });
  out.push({ href: SETTINGS_HREF, label: say("menu.settings", SETTINGS_LABEL) });
  return out;
}

/** Five tabs on a phone — Today · Find · Add a job · Funnel · You. The Funnel tab keeps its key, `pipeline`.
 *  Evaluate and Follow-ups are one tap further, on the section tabs above Triage and the Application kit. */
export function tabItems(pathname: string): TabItem[] {
  const active = activeRow(NAV, pathname);
  const any = (...keys: string[]) => !!active && keys.includes(active);
  return [
    { key: "today", label: "Today", href: TODAY_HREF, icon: LayoutDashboard, active: any("today") },
    { key: "find", label: "Find", href: EXPLORE_HREF, icon: Search, active: any("find") },
    { key: "add", label: "Add", href: WORKSPACE_HREF, icon: Plus, active: isActiveHref(WORKSPACE_HREF, pathname) },
    { key: "pipeline", label: "Funnel", href: PIPELINE_HREF, icon: ListChecks, active: any("apply", "interview", "close", "board", "analytics") },
    { key: "you", label: "You", href: page("narrative").href, icon: UserRound, active: any("profile", "artefacts") },
  ];
}


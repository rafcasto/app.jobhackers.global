import type { ComponentType } from "react";
import { Archive, BookOpen, Building2, Contact, Factory, FileText, IdCard, Layers, ListOrdered, MapPin, Medal, Navigation, Quote, ShieldBan, ShieldCheck, Sparkles, Store, Target, Trophy, UserRound, Wallet, type LucideProps } from "lucide-react";
import type { SectionValues, Workbook } from "@/lib/pipeline/types";

// The Compass and the Artefacts as one registry: pages → sections → fields. Every
// sectioned page renders from this (components/profile/SectionsPage), and the coach
// reads the same keys when it writes. Labels and asks are the JobHacking portal's.

export type PageKey = "narrative" | "true-north" | "companies" | "story-bank" | "master-cv" | "linkedin";
export type FieldKind = "text" | "textarea" | "list";

export interface FieldDef { key: string; label: string; kind: FieldKind; placeholder?: string; help?: string; rows?: number; limit?: number }
export interface SectionDef {
  key: string;
  page: PageKey;
  label: string;
  title: string;
  ask: string;
  icon: ComponentType<LucideProps>;
  fields: FieldDef[];
  /** For the row summary: which field to quote. */
  summaryField?: string;
}
export interface PageDef { key: PageKey; group: "compass" | "artefacts"; label: string; navLabel?: string; title: string; intro: string; href: string; icon: ComponentType<LucideProps> }

export const PAGES: readonly PageDef[] = [
  { key: "narrative", group: "compass", label: "Narrative", title: "Narrative", href: "/compass/narrative", icon: UserRound,
    intro: "Who you are: the contact block of every application, what you're best at, the one line under your name, and why you're moving." },
  { key: "true-north", group: "compass", label: "True North", title: "True North", href: "/compass/true-north", icon: Navigation,
    intro: "What you're aiming at. Every section fills a blank in the statement." },
  { key: "companies", group: "compass", label: "Target companies", title: "Target companies", href: "/compass/companies", icon: Building2,
    intro: "The companies you're going after — your Top 3, your Top 10 and the whole ranked field — plus the careers pages to watch." },
  { key: "story-bank", group: "artefacts", label: "Story Bank", title: "Story Bank", href: "/artefacts/story-bank", icon: BookOpen,
    intro: "The STAR+R stories behind every answer — five to ten master stories you adapt to the behavioural questions you get." },
  { key: "master-cv", group: "artefacts", label: "Master CV", title: "Master CV", href: "/artefacts/master-cv", icon: FileText,
    intro: "The one CV every tailored CV starts from. Markdown; every fact here is the allowlist a tailored CV may use." },
  { key: "linkedin", group: "artefacts", label: "LinkedIn profile", navLabel: "LN", title: "LinkedIn profile", href: "/artefacts/linkedin", icon: IdCard,
    intro: "The profile a recruiter reads before they reply. Built from the Narrative and the Story Bank, within LinkedIn's limits." },
];
export const ARTEFACTS_ICON = Archive;
export const findPage = (key: string) => PAGES.find((p) => p.key === key);

export const SECTIONS: readonly SectionDef[] = [
  // ---- Narrative ----
  { key: "contact", page: "narrative", label: "Contact details", title: "Contact details", icon: Contact, summaryField: "name",
    ask: "Your name, phone, email, LinkedIn, location and portfolio — the header of every generated CV.",
    fields: [
      { key: "name", label: "Full name", kind: "text" }, { key: "phone", label: "Phone", kind: "text" }, { key: "email", label: "Email", kind: "text" },
      { key: "linkedin", label: "LinkedIn URL", kind: "text" }, { key: "location", label: "Location", kind: "text" }, { key: "portfolio", label: "Portfolio / website", kind: "text" },
    ] },
  { key: "headline", page: "narrative", label: "Headline", title: "Headline", icon: Quote, summaryField: "headline",
    ask: "One line under your name that says what you do and for whom.",
    fields: [{ key: "headline", label: "Headline", kind: "text", limit: 120, placeholder: "Head of Applied AI who ships models into production for regulated industries" }] },
  { key: "story", page: "narrative", label: "Bridge story", title: "Bridge story", icon: Sparkles, summaryField: "story",
    ask: "Why you're leaving and where you're heading — the frame for every summary, cover letter and interview answer.",
    fields: [{ key: "story", label: "The story", kind: "textarea", rows: 6 }] },
  { key: "competencies", page: "narrative", label: "Core competencies", title: "Core competencies", icon: Layers, summaryField: "competencies",
    ask: "Your superpowers — the three to five things you do that the other candidates can't.",
    fields: [{ key: "competencies", label: "Competencies", kind: "list", help: "One per line, three to five." }] },
  // ---- True North ----
  { key: "industry", page: "true-north", label: "Target industry", title: "Target industry", icon: Factory, summaryField: "industry",
    ask: "The industry — and the sub-sector within it — you want to work in.",
    fields: [{ key: "industry", label: "Industry", kind: "text", placeholder: "climate-tech SaaS" }, { key: "subsectors", label: "Sub-sectors", kind: "list", help: "One per line." }] },
  { key: "roles", page: "true-north", label: "Target roles", title: "Target roles", icon: Target, summaryField: "role",
    ask: "The job title you're going for, and the role archetypes behind it — what a company is buying when it hires for it.",
    fields: [{ key: "role", label: "Job title", kind: "text", placeholder: "Product Owner" }, { key: "archetypes", label: "Role archetypes", kind: "list", help: "One per line — what the role is really about." }, { key: "exclude", label: "Titles to exclude", kind: "list" }] },
  { key: "seniority", page: "true-north", label: "Seniority", title: "Seniority", icon: Navigation, summaryField: "seniority",
    ask: "The level you're applying at — Senior, Lead, Head of. It goes in front of the title in your statement.",
    fields: [{ key: "seniority", label: "Seniority", kind: "text", placeholder: "Senior" }] },
  { key: "salary", page: "true-north", label: "Salary range", title: "Salary range", icon: Wallet, summaryField: "range",
    ask: "The range you're aiming at, the floor below which you walk, and how you talk about your number.",
    fields: [{ key: "range", label: "Target range", kind: "text", placeholder: "180,000 – 220,000 NZD" }, { key: "floor", label: "Walk-away floor", kind: "text" }, { key: "script", label: "How you say it", kind: "textarea", rows: 3 }] },
  { key: "location", page: "true-north", label: "Location", title: "Location", icon: MapPin, summaryField: "city",
    ask: "Where you'll be based, how flexible you are, and the rules on remote, hybrid and relocation.",
    fields: [{ key: "city", label: "Base", kind: "text", placeholder: "Auckland, New Zealand" }, { key: "policy", label: "Remote / hybrid / relocation", kind: "textarea", rows: 3 }] },
  { key: "work-rights", page: "true-north", label: "Work rights", title: "Work rights", icon: ShieldCheck, summaryField: "rights",
    ask: "Where you can work without sponsorship — a no-sponsorship posting is a hard blocker elsewhere.",
    fields: [{ key: "rights", label: "Work rights", kind: "text", placeholder: "NZ citizen · AU work rights" }] },
  { key: "company-type", page: "true-north", label: "Company type", title: "Company type", icon: Store, summaryField: "companyType",
    ask: "Startup, scale-up, multinational, government — the kind of place you do your best work.",
    fields: [{ key: "companyType", label: "Company type", kind: "text", placeholder: "Scaleup (established)" }] },
  { key: "boundaries", page: "true-north", label: "Boundaries", title: "Boundaries", icon: ShieldBan, summaryField: "never",
    ask: "What you refuse — the do-not-apply list the evaluation enforces before a report is written.",
    fields: [{ key: "never", label: "Never", kind: "list", help: "One per line." }, { key: "redFlags", label: "Red flags in a JD", kind: "list" }] },
  // ---- Target companies ----
  { key: "top3", page: "companies", label: "Top 3", title: "Top 3", icon: Trophy, summaryField: "companies",
    ask: "The three companies you'd take a call from tomorrow. Everything else is in service of these.",
    fields: [{ key: "companies", label: "Companies", kind: "list", help: "One per line." }] },
  { key: "top10", page: "companies", label: "Top 10", title: "Top 10", icon: Medal, summaryField: "companies",
    ask: "The next tier — right industry, right size, right stage.",
    fields: [{ key: "companies", label: "Companies", kind: "list" }] },
  { key: "top40", page: "companies", label: "Top 40", title: "Top 40", icon: ListOrdered, summaryField: "companies",
    ask: "The whole ranked field, sunrise and sunset. The scanner watches their careers pages.",
    fields: [{ key: "companies", label: "Companies", kind: "list" }] },
  { key: "watchlist", page: "companies", label: "Watchlist", title: "Watchlist", icon: Building2, summaryField: "urls",
    ask: "Careers pages and boards to check, one URL per line.",
    fields: [{ key: "urls", label: "Careers pages", kind: "list" }] },
  // ---- Artefacts (one section each; the rails fill in as each artefact is broken down) ----
  { key: "story-bank", page: "story-bank", label: "Stories", title: "Stories", icon: BookOpen, summaryField: "stories",
    ask: "Situation · Task · Action · Result · Reflection. One story per block, separated by a blank line.",
    fields: [{ key: "stories", label: "Stories", kind: "textarea", rows: 16 }] },
  { key: "master-cv", page: "master-cv", label: "Master CV", title: "Master CV", icon: FileText, summaryField: "cv",
    ask: "Markdown. Headings for roles; bullets for outcomes with numbers.",
    fields: [{ key: "cv", label: "CV (Markdown)", kind: "textarea", rows: 24 }] },
  { key: "linkedin-profile", page: "linkedin", label: "Profile", title: "Profile", icon: IdCard, summaryField: "headline",
    ask: "Headline (220 characters) and About (2,600). The counter turns red only over the limit.",
    fields: [{ key: "headline", label: "Headline", kind: "text", limit: 220 }, { key: "about", label: "About", kind: "textarea", rows: 10, limit: 2600 }, { key: "skills", label: "Top skills", kind: "list", help: "One per line, the pinned three first." }] },
];

export const sectionsFor = (page: PageKey) => SECTIONS.filter((s) => s.page === page);
export const findSection = (key: string) => SECTIONS.find((s) => s.key === key);
export const sectionHref = (page: PageDef, section: string) => `${page.href}?section=${section}`;

export type SectionState = "done" | "partial" | "empty";
export function sectionState(def: SectionDef, values: SectionValues | undefined): SectionState {
  if (!values) return "empty";
  const filled = def.fields.filter((f) => (values[f.key] ?? "").trim().length > 0).length;
  if (filled === 0) return "empty";
  return filled === def.fields.length ? "done" : "partial";
}
export function sectionSummary(def: SectionDef, values: SectionValues | undefined): string {
  const v = values?.[def.summaryField ?? def.fields[0].key]?.trim();
  if (!v) return "Not set";
  const first = v.split("\n").filter(Boolean);
  return first.length > 1 ? `${first[0]} +${first.length - 1}` : first[0] ?? "Not set";
}
export const listCount = (values: SectionValues | undefined, field: string) => (values?.[field] ?? "").split("\n").filter((l) => l.trim()).length;

// ---- The True North statement: one sentence, one template — never write a second. ----
export interface TrueNorthBlanks { seniority?: string; role?: string; industry?: string; location?: string; salary?: string; companyType?: string }
export function trueNorthBlanks(wb: Workbook | null | undefined): TrueNorthBlanks {
  return {
    seniority: wb?.seniority?.seniority, role: wb?.roles?.role, industry: wb?.industry?.industry,
    location: wb?.location?.city, salary: wb?.salary?.range, companyType: wb?.["company-type"]?.companyType,
  };
}
export const TRUE_NORTH_SECTION: Record<keyof TrueNorthBlanks, string> = { seniority: "seniority", role: "roles", industry: "industry", location: "location", salary: "salary", companyType: "company-type" };
export const TRUE_NORTH_PLACEHOLDER: Record<keyof TrueNorthBlanks, string> = { seniority: "level", role: "job title", industry: "industry", location: "location", salary: "salary range", companyType: "company type" };

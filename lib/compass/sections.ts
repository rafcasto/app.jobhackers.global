import type { ComponentType } from "react";
import { Archive, Award, BookOpen, Building2, Contact, Eye, Factory, FileText, Filter, IdCard, Layers, MapPin, Newspaper, Navigation, Quote, ShieldBan, ShieldCheck, Sparkles, Store, Target, UserRound, Wallet, type LucideProps } from "lucide-react";
import { JOB_BOARD_CATALOG } from "../discover/jobBoards";
import type { SectionValues, Workbook } from "@/lib/pipeline/types";

// The Compass and the Artefacts as one registry: pages → sections → fields. Every sectioned
// page renders from this, the coach reads the same keys, and the in-app evaluation and CV
// tailoring (app/api/modes/route.ts) score against them. Everything lives here, in the app —
// which field feeds which part of the evaluation is in docs/CAREEROPS_MAPPING.md.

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
    intro: "Who you are: the contact block of every application, what you're best at, the one line under your name, why you're moving, and the proof." },
  { key: "true-north", group: "compass", label: "True North", title: "True North", href: "/compass/true-north", icon: Navigation,
    intro: "What you're aiming at. Every section fills a blank in the statement — and a line in the evaluation that scores each posting against you." },
  { key: "companies", group: "compass", label: "Target companies", title: "Target companies", href: "/compass/companies", icon: Building2,
    intro: "The companies you're going after, each with its careers page, plus the boards you keep an eye on. The title keywords that say which postings are yours live under True North › Target roles." },
  { key: "story-bank", group: "artefacts", label: "Story Bank", title: "Story Bank", href: "/artefacts/story-bank", icon: BookOpen,
    intro: "The STAR+R stories behind every answer — five to ten master stories you adapt to the behavioural questions you get." },
  { key: "master-cv", group: "artefacts", label: "Master CV", title: "Master CV", href: "/artefacts/master-cv", icon: FileText,
    intro: "The one CV every tailored CV starts from. Markdown; every fact here is the allowlist a tailored CV may use — nothing gets invented past it." },
  { key: "linkedin", group: "artefacts", label: "LinkedIn profile", navLabel: "LN", title: "LinkedIn profile", href: "/artefacts/linkedin", icon: IdCard,
    intro: "The profile a recruiter reads before they reply. Built from the Narrative and the Story Bank, within LinkedIn's limits." },
];
export const ARTEFACTS_ICON = Archive;
export const findPage = (key: string) => PAGES.find((p) => p.key === key);

export const SECTIONS: readonly SectionDef[] = [
  // ---- Narrative — identity, headline, story, competencies, proof: the CV header and the evidence ----
  { key: "contact", page: "narrative", label: "Contact details", title: "Contact details", icon: Contact, summaryField: "name",
    ask: "Your name, phone, email, LinkedIn, location and portfolio — the header of every generated CV and the contact block of every application form.",
    fields: [
      { key: "name", label: "Full name", kind: "text" }, { key: "phone", label: "Phone", kind: "text" }, { key: "email", label: "Email", kind: "text" },
      { key: "linkedin", label: "LinkedIn URL", kind: "text" }, { key: "github", label: "GitHub", kind: "text", placeholder: "github.com/you" },
      { key: "location", label: "Location", kind: "text", placeholder: "Auckland, New Zealand" }, { key: "portfolio", label: "Portfolio / website", kind: "text" },
    ] },
  { key: "headline", page: "narrative", label: "Headline", title: "Headline", icon: Quote, summaryField: "headline",
    ask: "One line under your name that says what you do and for whom.",
    fields: [{ key: "headline", label: "Headline", kind: "text", limit: 120, placeholder: "Head of Applied AI who ships models into production for regulated industries" }] },
  { key: "story", page: "narrative", label: "Bridge story", title: "Bridge story", icon: Sparkles, summaryField: "story",
    ask: "Why you're leaving and where you're heading — the frame for every CV summary, cover letter and interview answer.",
    fields: [{ key: "story", label: "The story", kind: "textarea", rows: 6 }] },
  { key: "competencies", page: "narrative", label: "Core competencies", title: "Core competencies", icon: Layers, summaryField: "competencies",
    ask: "Your superpowers — the three to five things you do that the other candidates can't. The evaluation looks for them in every JD.",
    fields: [{ key: "competencies", label: "Competencies", kind: "list", help: "One per line, three to five." }] },
  { key: "proof", page: "narrative", label: "Proof points", title: "Proof points", icon: Award, summaryField: "proof",
    ask: "Quantified accomplishments with a number in them — the evidence a requirement gets matched against. Exact figures only; a figure not here or in the Master CV is never claimed.",
    fields: [{ key: "proof", label: "Proof points", kind: "list", help: "One per line: Name — hero metric — URL (optional). e.g. “Eval harness — cut model regressions 40% — github.com/…”" }] },
  // ---- True North — targets, comp, location, rights, boundaries: the gates and dimensions of every score ----
  { key: "industry", page: "true-north", label: "Target industry", title: "Target industry", icon: Factory, summaryField: "industry",
    ask: "The industry — and the sub-sectors within it — you want to work in.",
    fields: [{ key: "industry", label: "Industry", kind: "text", placeholder: "climate-tech SaaS" }, { key: "subsectors", label: "Sub-sectors", kind: "list", help: "One per line." }] },
  { key: "roles", page: "true-north", label: "Target roles", title: "Target roles", icon: Target, summaryField: "role",
    ask: "The job title you're going for and the role archetypes behind it, in your own words. The AI reads them into the titles every scan matches against, and the evaluation scores every posting's archetype fit against them: a direct hit scores 4–5, an adjacent title 3, a mismatch 1–2.",
    fields: [
      { key: "role", label: "Job title", kind: "text", placeholder: "Head of Applied AI" },
      { key: "archetypes", label: "Role archetypes", kind: "textarea", rows: 6,
        placeholder: "AI Platform Lead, Head level, my main target: roles like Head of ML Platform, AI Infrastructure Lead, Staff ML Engineer. Not sales or pre-sales roles. Solutions Architect, Senior, a backup option: Solutions Engineer, Customer Engineer, Forward Deployed Engineer.",
        help: "Describe each archetype as you'd say it: its name, the level, whether it's your main target or a backup, the job titles it covers, what you don't want. The AI reads this once whenever it changes — the lines below show how." },
      { key: "framing", label: "Adaptive framing", kind: "list", help: "One per archetype: Archetype: what to emphasise about you (proof: which CV line proves it)." },
      { key: "keywords", label: "Extra title keywords", kind: "list", help: "Optional, advanced. Title words to match on top of what the AI read from your archetypes. One per line." },
      { key: "exclude", label: "Always exclude", kind: "list", help: "Optional, advanced. Title words that rule a posting out whatever the archetypes say — exclusions always win. One per line." },
    ] },
  { key: "seniority", page: "true-north", label: "Seniority", title: "Seniority", icon: Navigation, summaryField: "seniority",
    ask: "The level you're applying at — Senior, Lead, Head of. It goes in front of the title in your statement, and the evaluation flags a posting levelled above or below it.",
    fields: [{ key: "seniority", label: "Seniority", kind: "text", placeholder: "Head of" }, { key: "calibration", label: "Natural level by company stage", kind: "textarea", rows: 3, placeholder: "Head of at a scale-up; Director at an enterprise; VP at a seed startup" }] },
  { key: "salary", page: "true-north", label: "Salary range", title: "Salary range", icon: Wallet, summaryField: "range",
    ask: "The range you're aiming at, the floor below which you walk, and how you talk about your number. The floor is a hard gate: a posting under it fails before it is scored.",
    fields: [
      { key: "range", label: "Target range", kind: "text", placeholder: "180,000 – 220,000" }, { key: "currency", label: "Currency", kind: "text", placeholder: "NZD" },
      { key: "floor", label: "Walk-away floor", kind: "text", placeholder: "160,000" }, { key: "script", label: "Negotiation script", kind: "textarea", rows: 3, placeholder: "What you say when the offer comes in low, or they push a location discount." },
    ] },
  { key: "location", page: "true-north", label: "Location", title: "Location", icon: MapPin, summaryField: "city",
    ask: "Where you'll be based, how flexible you are, and the rules on remote, hybrid and relocation — the location dimension of every score.",
    fields: [
      { key: "city", label: "Base", kind: "text", placeholder: "Auckland, New Zealand" }, { key: "timezone", label: "Timezone", kind: "text", placeholder: "NZST" },
      { key: "policy", label: "Remote / hybrid / relocation policy", kind: "textarea", rows: 3, placeholder: "Fully remote 5 · hybrid ≤ 2 days 4 · on-site local 3 · relocation only above the top of my range" },
    ] },
  { key: "work-rights", page: "true-north", label: "Work rights", title: "Work rights", icon: ShieldCheck, summaryField: "authorizedIn",
    ask: "Where you can already work. A posting that says “no sponsorship” for a country not on this list is a hard blocker; silence on sponsorship is neutral.",
    fields: [
      { key: "authorizedIn", label: "Authorised to work in", kind: "list", help: "Countries or regions, one per line." },
      { key: "needsSponsorship", label: "Need sponsorship elsewhere?", kind: "text", placeholder: "No" },
      { key: "rights", label: "Visa status, in your words", kind: "text", placeholder: "NZ citizen · AU work rights" },
    ] },
  { key: "company-type", page: "true-north", label: "Company type", title: "Company type", icon: Store, summaryField: "companyType",
    ask: "Startup, scale-up, multinational, government — the kind of place you do your best work, and the culture signals a posting must show.",
    fields: [{ key: "companyType", label: "Company type", kind: "text", placeholder: "Scaleup (established)" }, { key: "culture", label: "Culture signals you require", kind: "list", help: "One per line — what a posting must show to pass the culture screen. e.g. “remote-first”, “engineering-led”, “no founder-mode language”" }] },
  { key: "boundaries", page: "true-north", label: "Boundaries", title: "Boundaries", icon: ShieldBan, summaryField: "never",
    ask: "What you refuse. Dealbreakers stop an evaluation before it is scored; companies on the do-not-apply list are never scanned or evaluated.",
    fields: [
      { key: "never", label: "Dealbreakers", kind: "list", help: "One per line — a hard no, not a preference. e.g. “5 days on site”, “equity-only comp”" },
      { key: "redFlags", label: "Red flags in a JD", kind: "list", help: "Wording that costs a posting points. One per line." },
      { key: "blacklist", label: "Do-not-apply companies", kind: "list", help: "One per line: Company — reason." },
    ] },
  // ---- Target companies — the tracked companies and the boards to check (career-ops' portals: tracked_companies) ----
  { key: "tracked", page: "companies", label: "Tracked companies", title: "Tracked companies", icon: Building2, summaryField: "companies",
    ask: "The companies you'd take a call from, best first. Add the careers URL so each one is a click away and Discover can scan it. Until you save this list it holds the starter list, 40 companies from career-ops' defaults that Discover can read, mostly AI and tech: keep what fits, delete the rest, add your own.",
    fields: [{ key: "companies", label: "Companies", kind: "list", help: "One per line: Company — careers page URL (optional)." }] },
  { key: "watchlist", page: "companies", label: "Watchlist", title: "Watchlist", icon: Eye, summaryField: "urls",
    ask: "Boards and careers pages to check that aren't a target company, one URL per line.",
    fields: [{ key: "urls", label: "Careers pages and boards", kind: "list" }] },
  { key: "job-boards", page: "companies", label: "Job boards", title: "Job boards", icon: Newspaper, summaryField: "boards",
    ask: "Boards that list many employers' roles — career-ops' job_boards, read by the same providers as your tracked companies. Discover reads up to 10 of them each scan; their roles go through the same filters, scoring and inbox rule. Until you save this, career-ops' default is used.",
    fields: [{ key: "boards", label: "Boards", kind: "list", help: `One per line, by name: ${JOB_BOARD_CATALOG.map((b) => b.name).join(" · ")}` }] },
  { key: "scan-filters", page: "companies", label: "Scan filters", title: "Scan filters", icon: Filter, summaryField: "countries",
    ask: "Where Discover keeps roles from, and how old a posting may be. career-ops' location filter and posting-age limit: roles in your countries always pass, roles in your cities pass, roles in a blocked place are dropped, and a role with no location passes. Until you save this, your Work rights countries and a 45-day limit are used.",
    fields: [
      { key: "countries", label: "Countries", kind: "list", help: "One per line. A role naming one of these passes even if it also names a blocked place. Remote and Hybrid aren't places, so they're left out." },
      { key: "cities", label: "Cities", kind: "list", help: "One per line, for roles that name only a city. Leave countries and cities empty to keep roles from anywhere." },
      { key: "block", label: "Blocked places", kind: "list", help: "One per line. Roles that name only these places are dropped." },
      { key: "maxAgeDays", label: "Maximum posting age (days)", kind: "text", placeholder: "45", help: "Older postings are hidden; a posting with no date is kept. 0 turns this off." },
    ] },
  { key: "priority", page: "companies", label: "Priority companies", title: "Priority companies", icon: Sparkles, summaryField: "companies",
    ask: "Companies you want surfaced whatever the first pass says — a warm intro, a specific interest. The triage returns Pass for them regardless of score; the full evaluation still scores them honestly.",
    fields: [{ key: "companies", label: "Companies", kind: "list", help: "One per line: Company — reason (optional)." }] },
  // ---- Artefacts — the Master CV, the Story Bank, the LinkedIn profile ----
  { key: "story-bank", page: "story-bank", label: "Stories", title: "Stories", icon: BookOpen, summaryField: "stories",
    ask: "One story per block, separated by a blank line: a title line, then S: T: A: R: and Reflection: lines. Figures only if they are in the Master CV.",
    fields: [{ key: "stories", label: "Stories", kind: "textarea", rows: 16, placeholder: "[Leadership] Turning around the eval pipeline\nS: Model regressions were reaching production weekly.\nT: Own the release gate.\nA: Built an eval harness and made it the merge check.\nR: Regressions fell 40% in a quarter.\nReflection: Ship the gate before the model.\nBest for: ambiguity, ownership" }] },
  { key: "master-cv", page: "master-cv", label: "Master CV", title: "Master CV", icon: FileText, summaryField: "cv",
    ask: "Markdown. `## ` for sections, `### ` for each role with dates, bullets for outcomes with numbers. This is the one source every tailored CV and every evidence match reads.",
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

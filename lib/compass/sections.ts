import type { ComponentType } from "react";
import { Archive, Award, Clock, BookOpen, Building2, Contact, FileText, IdCard, Languages, Layers, MapPin, Newspaper, Navigation, Quote, ScrollText, ShieldBan, ShieldCheck, Sparkles, Store, Target, UserRound, Wallet, type LucideProps } from "lucide-react";
import { JOB_BOARD_CATALOG } from "../discover/jobBoards";
import { MARKET_LABELS } from "../modes/careerops/market-labels.generated";
import type { SectionValues, Workbook } from "@/lib/pipeline/types";
import { targetLocations } from "./location";

// The Profile, Portals and materials (CV, Story bank) as one registry: pages → sections → fields. Every sectioned
// page renders from this, the coach reads the same keys, and the in-app evaluation and CV
// tailoring (app/api/modes/route.ts) score against them. Everything lives here, in the app —
// which field feeds which part of the evaluation is in docs/CAREEROPS_MAPPING.md.

export type PageKey = "narrative" | "true-north" | "companies" | "story-bank" | "master-cv" | "linkedin" | "article-digest";
/** switch: stored "on" / "off"; empty (never saved) reads as on. */
export type FieldKind = "text" | "textarea" | "list" | "switch";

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
  /** A section shown on one page but stored in another section's fields (section → field per field key). Intake skips it. */
  storedIn?: { section: string; fields: Record<string, string> };
  /** Rules the member writes by hand, never a fact to read out of a document: intake leaves it alone. */
  noIntake?: boolean;
}
/** Sidebar groups, named as career-ops' user layer: the profile (profile.yml + _profile.md), the search (portals.yml), the materials (cv.md, story-bank.md). */
export type PageGroup = "profile" | "search" | "materials";
export interface PageDef { key: PageKey; group: PageGroup; label: string; navLabel?: string; title: string; intro: string; href: string; icon: ComponentType<LucideProps> }

// Keys are the stored Firestore keys and never change; labels and hrefs follow career-ops (docs/TERMINOLOGY_REALIGNMENT.md).
export const PAGES: readonly PageDef[] = [
  { key: "narrative", group: "profile", label: "Narrative", title: "Narrative", href: "/profile/narrative", icon: UserRound,
    intro: "Who you are: the contact block of every application, your headline, your exit narrative, your superpowers and the proof points behind them." },
  { key: "true-north", group: "profile", label: "Targets", title: "Targets", href: "/profile/targets", icon: Navigation,
    intro: "What you're aiming at: target roles, compensation, location and dealbreakers. Every posting is scored against these." },
  { key: "companies", group: "profile", label: "Target companies", title: "Target companies", href: "/profile/target-companies", icon: Building2,
    intro: "Where the scan looks: the companies you track and their careers pages, the job boards, how old a posting may be, your priority companies, and the daily scan. Which roles match comes from your Targets: archetypes, level, compensation and location." },
  { key: "story-bank", group: "materials", label: "Story bank", title: "Story bank", href: "/story-bank", icon: BookOpen,
    intro: "The STAR+R stories behind every answer — five to ten master stories you adapt to the behavioural questions you get." },
  { key: "master-cv", group: "materials", label: "CV", title: "CV", href: "/cv", icon: FileText,
    intro: "Your master CV: the one every tailored CV starts from. A tailored CV only uses facts written here — nothing gets invented past it." },
  { key: "linkedin", group: "materials", label: "LinkedIn", title: "LinkedIn profile", href: "/linkedin", icon: IdCard,
    intro: "The profile a recruiter reads before they reply. Built from your Narrative and Story bank, within LinkedIn's limits." },
  // Article digest lives with the other source documents (Artefacts); its stored key stays "digest", so nothing that reads it changes.
  { key: "article-digest", group: "materials", label: "Article digest", title: "Article digest", href: "/article-digest", icon: ScrollText,
    intro: "The detailed proof behind your proof points, per project: hero metrics, architecture, key decisions and your role. The evaluation quotes it as evidence beside your CV." },
];
export const ARTEFACTS_ICON = Archive;
export const findPage = (key: string) => PAGES.find((p) => p.key === key);
export const findPageByHref = (href: string) => PAGES.find((p) => p.href === href);

export const SECTIONS: readonly SectionDef[] = [
  // ---- Narrative — profile.yml candidate + narrative (headline, exit_story, superpowers, proof_points). article-digest.md is its own page (Artefacts) but sits here to keep the order. ----
  { key: "contact", page: "narrative", label: "Candidate", title: "Candidate", icon: Contact, summaryField: "name",
    ask: "Your name, phone, email, LinkedIn, location and portfolio — the header of every generated CV and the contact block of every application form.",
    fields: [
      { key: "name", label: "Full name", kind: "text" }, { key: "phone", label: "Phone", kind: "text" }, { key: "email", label: "Email", kind: "text" },
      { key: "linkedin", label: "LinkedIn URL", kind: "text" }, { key: "github", label: "GitHub", kind: "text", placeholder: "github.com/you" },
      { key: "location", label: "Location", kind: "text", placeholder: "Auckland, New Zealand", help: "Where you live now, for your CV's header. Empty: your first Targets location." }, { key: "portfolio", label: "Portfolio / website", kind: "text" },
    ] },
  { key: "headline", page: "narrative", label: "Headline", title: "Headline", icon: Quote, summaryField: "headline",
    ask: "One line under your name that says what you do and for whom.",
    fields: [{ key: "headline", label: "Headline", kind: "text", limit: 120, placeholder: "Head of Applied AI who ships models into production for regulated industries" }] },
  { key: "story", page: "narrative", label: "Exit narrative", title: "Exit narrative", icon: Sparkles, summaryField: "story",
    ask: "Why you're leaving and where you're heading — the frame for every CV summary, cover letter and interview answer.",
    fields: [{ key: "story", label: "Exit narrative", kind: "textarea", rows: 6 }] },
  { key: "competencies", page: "narrative", label: "Superpowers", title: "Superpowers", icon: Layers, summaryField: "competencies",
    ask: "Your superpowers — the three to five things you do that the other candidates can't. The evaluation looks for them in every JD.",
    fields: [{ key: "competencies", label: "Superpowers", kind: "list", help: "One per line, three to five." }] },
  { key: "proof", page: "narrative", label: "Proof points", title: "Proof points", icon: Award, summaryField: "proof",
    ask: "Quantified accomplishments with a number in them — the evidence a requirement gets matched against. Exact figures only; a figure not here or in your CV is never claimed.",
    fields: [{ key: "proof", label: "Proof points", kind: "list", help: "One per line: Name — hero metric — URL (optional). e.g. “Eval harness — cut model regressions 40% — github.com/…”" }] },
  { key: "digest", page: "article-digest", label: "Article digest", title: "Article digest", icon: ScrollText, summaryField: "digest",
    ask: "career-ops' article-digest.md — the detailed proof behind your proof points: per project or case study, the hero metrics with their before and after, the architecture, the key decisions and your role. The evaluation quotes it as evidence beside your CV, and for a project's numbers it wins over the CV; a tailored CV and cover letter may claim what it states. Proof points above stay the one-line summary the inbox triage reads.",
    fields: [{ key: "digest", label: "Article digest (Markdown)", kind: "textarea", rows: 20,
      placeholder: "## IDEXX: QE practice built from scratch\n**Role:** Test Automation Architect · **Date:** 2023-11 – 2025-04\n\n### Hero metrics\n- Releases went from monthly to weekly in 6 months\n\n### Architecture\n- …\n\n### Key decisions\n- …",
      help: "Markdown, one ## heading per project. Bring in your article-digest.md from Import (it is copied as-is), or write it here. Exact figures only." }] },
  { key: "voice-dna", page: "narrative", label: "Voice DNA", title: "Voice DNA", icon: Quote, summaryField: "dna", noIntake: true,
    ask: "career-ops' voice-dna.md — optional. Its banned words and patterns guard everything written for you, CV bullets included; its conversational voice shapes only letters, outreach and follow-ups. Your own facts always win: it changes wording, never content. Wording you write here also counts as yours in the CV voice check.",
    fields: [{ key: "dna", label: "Voice DNA (Markdown)", kind: "textarea", rows: 18, help: "Start from career-ops' template and make it yours, or leave it empty." }] },
  { key: "language", page: "narrative", label: "Language", title: "Language", icon: Languages, summaryField: "output",
    ask: "career-ops' language settings. Output language: what every report, letter, email, message and answer is written in, whatever the posting's language — English when empty. Markets: the job markets you are actively applying in; each adds that market's vocabulary and rules (benefits, contracts, legal terms) to the evaluation, cover letters and form answers. The first is primary.",
    fields: [
      { key: "output", label: "Output language", kind: "text", placeholder: "en", help: "An ISO language code: en, es, de, fr, pt-BR, zh-CN…" },
      { key: "markets", label: "Markets", kind: "list", help: `Optional. One per line, primary first: ${Object.entries(MARKET_LABELS).map(([k, v]) => `${k} (${v})`).join(" · ")} · modes (the global rules, for a market with no set of its own)` },
    ] },
  // ---- Targets — profile.yml target_roles, compensation, location + _profile.md: the gates and dimensions of every score ----
  { key: "roles", page: "true-north", label: "Target roles", title: "Target roles", icon: Target, summaryField: "role",
    ask: "The job title you're going for and the role archetypes behind it, in your own words. The AI reads them into the titles every scan matches against, and the evaluation scores every posting's archetype fit against them: a direct hit scores 4–5, an adjacent title 3, a mismatch 1–2.",
    fields: [
      { key: "role", label: "Primary role", kind: "text", placeholder: "Head of Applied AI" },
      { key: "archetypes", label: "Archetypes", kind: "textarea", rows: 6,
        placeholder: "AI Platform Lead, Head level, my main target: roles like Head of ML Platform, AI Infrastructure Lead, Staff ML Engineer. Not sales or pre-sales roles. Solutions Architect, Senior, a backup option: Solutions Engineer, Customer Engineer, Forward Deployed Engineer.",
        help: "Describe each archetype as you'd say it: its name, the level, whether it's your main target or a backup, the job titles it covers, what you don't want. The AI reads this once whenever it changes — the lines below show how." },
      { key: "framing", label: "Adaptive framing", kind: "list", help: "One per archetype: Archetype: what to emphasise about you (proof: which CV line proves it)." },
    ] },
  { key: "seniority", page: "true-north", label: "Level", title: "Natural level & company-stage calibration", icon: Navigation, summaryField: "seniority",
    ask: "The level you're applying at — Senior, Lead, Head of. It goes in front of the title in your target statement, and the evaluation flags a posting levelled above or below it.",
    fields: [{ key: "seniority", label: "Natural level", kind: "text", placeholder: "Head of" }, { key: "calibration", label: "Company-stage calibration", kind: "textarea", rows: 3, placeholder: "Head of at a scale-up; Director at an enterprise; VP at a seed startup" }] },
  { key: "salary", page: "true-north", label: "Compensation", title: "Compensation", icon: Wallet, summaryField: "range",
    ask: "Your target range, the minimum below which you walk, and your negotiation scripts. The minimum is a hard gate: a posting under it fails before it is scored.",
    fields: [
      { key: "range", label: "Target range", kind: "text", placeholder: "180,000 – 220,000" }, { key: "currency", label: "Currency", kind: "text", placeholder: "NZD" },
      { key: "floor", label: "Minimum (walk-away)", kind: "text", placeholder: "160,000" }, { key: "script", label: "Negotiation scripts", kind: "textarea", rows: 3, placeholder: "What you say when the offer comes in low, or they push a location discount." },
    ] },
  { key: "location", page: "true-north", label: "Location", title: "Location", icon: MapPin, summaryField: "city",
    ask: "Every place you'd be based, how flexible you are, and the rules on remote, hybrid and relocation — the location dimension of every score. Your Find jobs location filter uses these cities unless you set it yourself.",
    fields: [
      { key: "city", label: "Locations", kind: "list", placeholder: "Auckland, New Zealand\nWellington, New Zealand", help: "One per line, home first. Empty: your Candidate location (Narrative)." }, { key: "timezone", label: "Timezone", kind: "text", placeholder: "NZST" },
      { key: "policy", label: "Location policy", kind: "textarea", rows: 3, placeholder: "Fully remote 5 · hybrid ≤ 2 days 4 · on-site local 3 · relocation only above the top of my range" },
    ] },
  { key: "work-rights", page: "true-north", label: "Visa status", title: "Visa status", icon: ShieldCheck, summaryField: "authorizedIn",
    ask: "Where you can already work. A posting that says “no sponsorship” for a country not on this list is a hard blocker; silence on sponsorship is neutral.",
    fields: [
      { key: "authorizedIn", label: "Authorized in", kind: "list", help: "Countries or regions, one per line." },
      { key: "needsSponsorship", label: "Needs sponsorship?", kind: "text", placeholder: "No" },
      { key: "rights", label: "Visa status", kind: "text", placeholder: "NZ citizen · AU work rights" },
    ] },
  { key: "company-type", page: "true-north", label: "Culture screen", title: "Culture screen", icon: Store, summaryField: "culture",
    ask: "career-ops' culture_screen.require: the culture signals a posting must show. The evaluation scores its Cultural signals dimension against them.",
    fields: [{ key: "culture", label: "Culture signals you require", kind: "list", help: "One per line — what a posting must show to pass the culture screen. e.g. “remote-first”, “engineering-led”, “no founder-mode language”" }] },
  { key: "boundaries", page: "true-north", label: "Dealbreakers", title: "Dealbreakers & blacklist", icon: ShieldBan, summaryField: "never",
    ask: "What you refuse. Dealbreakers stop an evaluation before it is scored; companies on the blacklist are never scanned or evaluated.",
    fields: [
      { key: "never", label: "Dealbreakers", kind: "list", help: "One per line — a hard no, not a preference. e.g. “5 days on site”, “equity-only comp”" },
      { key: "redFlags", label: "Red flags in a JD", kind: "list", help: "Wording that costs a posting points. One per line." },
      { key: "blacklist", label: "Blacklist", kind: "list", help: "One per line: Company — reason." },
    ] },
  // ---- Target companies — career-ops' portals.yml: tracked_companies, job_boards, max_posting_age_days, salary_filter, workplace_filter, employment_type_filter, skip_tiers. Titles match the Targets archetypes; location_filter is Targets › Location. ----
  { key: "tracked", page: "companies", label: "Tracked companies", title: "Tracked companies", icon: Building2, summaryField: "companies",
    ask: "career-ops' tracked_companies — the companies you'd take a call from, best first, each with its careers page so the scan can read it. A bare careers page or board URL works too. Until you save this list it holds the starter list, 40 companies from career-ops' defaults that the scan can read, mostly AI and tech: keep what fits, delete the rest, add your own.",
    fields: [{ key: "companies", label: "Companies", kind: "list", help: "One per line: Company — careers page URL (optional), or just the URL." }] },
  { key: "job-boards", page: "companies", label: "Job boards", title: "Job boards", icon: Newspaper, summaryField: "boards",
    ask: "Boards that list many employers' roles — career-ops' job_boards, read by the same providers as your tracked companies. The scan reads up to 10 of them each time; their roles go through the same filters, scoring and inbox rule. Until you save this, career-ops' default is used.",
    fields: [{ key: "boards", label: "Boards", kind: "list", help: `One per line, by name: ${JOB_BOARD_CATALOG.map((b) => b.name).join(" · ")}` }] },
  { key: "scan-filters", page: "companies", label: "Posting age", title: "Posting age", icon: Clock, summaryField: "maxAgeDays",
    ask: "career-ops' max_posting_age_days: how old a posting may be. The scan keeps roles from your Targets › Location (and roles with no location); this sets only the age. 45 days unless you set it.",
    fields: [
      { key: "maxAgeDays", label: "Max posting age (days)", kind: "text", placeholder: "45", help: "Older postings are hidden; a posting with no date is kept. 0 turns this off." },
    ] },
  { key: "job-filters", page: "companies", label: "Workplace & job type", title: "Workplace & job type", icon: Wallet, summaryField: "workplace", noIntake: true,
    ask: "career-ops' workplace_filter and employment_type_filter. A role whose posting doesn't say passes each one — only roles that say otherwise are hidden, and the scan counts them. Pay and level come from your Targets: roles paying below your Compensation minimum, or titled below your Level, are hidden too.",
    fields: [
      { key: "workplace", label: "Workplace", kind: "list", help: "One per line: Remote, Hybrid, On-site. Empty keeps every workplace." },
      { key: "employment", label: "Job type", kind: "list", help: "One per line: Full time, Part time, Contract, Temporary, Internship. Empty keeps every type." },
    ] },
  { key: "priority", page: "companies", label: "Priority companies", title: "Priority companies", icon: Sparkles, summaryField: "companies",
    ask: "Companies you want surfaced whatever the quick score says — a warm intro, a specific interest. The quick score returns Pass for them regardless of score; the full evaluation still scores them honestly.",
    fields: [{ key: "companies", label: "Companies", kind: "list", help: "One per line: Company — reason (optional)." }] },
  // ---- Materials — cv.md, story-bank.md, the LinkedIn profile ----
  { key: "story-bank", page: "story-bank", label: "Stories", title: "Stories", icon: BookOpen, summaryField: "stories",
    ask: "One story per block, separated by a blank line: a title line, then S: T: A: R: and Reflection: lines. Figures only if they are in your CV.",
    fields: [{ key: "stories", label: "Stories", kind: "textarea", rows: 16, placeholder: "[Leadership] Turning around the eval pipeline\nS: Model regressions were reaching production weekly.\nT: Own the release gate.\nA: Built an eval harness and made it the merge check.\nR: Regressions fell 40% in a quarter.\nReflection: Ship the gate before the model.\nBest for: ambiguity, ownership" }] },
  { key: "master-cv", page: "master-cv", label: "cv.md", title: "cv.md", icon: FileText, summaryField: "cv",
    ask: "Markdown. `## ` for sections, `### ` for each role with dates, bullets for outcomes with numbers. This is the one source every tailored CV and every evidence match reads. To keep an entry out of generated CVs, put `<!-- visibility: hidden -->` on the line under its heading; `<!-- visibility: ask -->` lets you approve it per application.",
    fields: [{ key: "cv", label: "CV (Markdown)", kind: "textarea", rows: 24 }] },
  // ---- config/cv-facts.json — the CV fact gate's rules (verify-cv-facts.mjs, lib/pdf/factGate.ts) ----
  { key: "cv-facts", page: "master-cv", label: "Fact rules", title: "Fact rules", icon: ShieldCheck, summaryField: "forbidden_phrases", noIntake: true,
    ask: "career-ops' config/cv-facts.json: what the fact check on a generated CV allows, blocks and warns about. Optional — the check reads your CV either way. Add an exception only when it's true and you can back it up.",
    fields: [
      { key: "allow_metrics", label: "Allowed numbers", kind: "list", help: "One per line, numbers your CV doesn't state but you can prove, e.g. “10 users”." },
      { key: "allow_facts", label: "Allowed facts and wording", kind: "list", help: "One per line: a title, employer, tool or phrase your CV doesn't state but is true. Also counts as your own wording for the voice check." },
      { key: "allow_swaps", label: "Allowed verb changes", kind: "list", help: "One per line, “source word -> CV word”, e.g. “evaluated -> conducted”: a true restatement of a bullet's verb." },
      { key: "forbidden_phrases", label: "Forbidden phrases", kind: "list", help: "One per line. A generated CV containing one is blocked, e.g. “Fortune 500”." },
      { key: "warn_phrases", label: "Warning phrases", kind: "list", help: "One per line. A generated CV containing one gets a warning, e.g. “maybe”." },
    ] },
  { key: "linkedin-profile", page: "linkedin", label: "Profile", title: "Profile", icon: IdCard, summaryField: "headline", noIntake: true,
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

// ---- The target statement (Targets page): one sentence, one template — never write a second. ----
export interface TrueNorthBlanks { seniority?: string; role?: string; location?: string; salary?: string }
export function trueNorthBlanks(wb: Workbook | null | undefined): TrueNorthBlanks {
  return {
    seniority: wb?.seniority?.seniority, role: wb?.roles?.role,
    location: targetLocations(wb).join(" or ") || undefined, salary: wb?.salary?.range,
  };
}
export const TRUE_NORTH_SECTION: Record<keyof TrueNorthBlanks, string> = { seniority: "seniority", role: "roles", location: "location", salary: "salary" };
export const TRUE_NORTH_PLACEHOLDER: Record<keyof TrueNorthBlanks, string> = { seniority: "level", role: "job title", location: "location", salary: "salary range" };

import { PAGES, SECTIONS, findPage, findSection, sectionHref, type FieldKind } from "@/lib/compass/sections";
import type { Workbook } from "@/lib/pipeline/types";

// Intake, the career-ops way (modes/intake.md + modes/_onboarding.md), laid over the profile and the
// materials: the member's documents become proposals for the registry's fields, one per field, and
// nothing is written without their confirmation. This file is the two tables that drive it —
// what intake may fill (every field of every section) and what career-ops' onboarding asks that a
// document can't answer (the questions, each pointing at the section that holds the answer).

export type SourceKind = "cv" | "linkedin" | "diploma" | "reference" | "ai-export" | "other";
export const SOURCE_KINDS: { key: SourceKind; label: string; help: string; feeds: string }[] = [
  { key: "cv", label: "CV / résumé", help: ".pdf, .docx, .md or .txt", feeds: "cv.md, candidate, headline, superpowers, proof points, and Targets: primary role, a draft of your archetypes, industry, level, locations" },
  { key: "linkedin", label: "LinkedIn export", help: "Profile → More → Save to PDF", feeds: "LinkedIn headline and About, skills, certifications, location, the LinkedIn URL" },
  { key: "diploma", label: "Diploma or transcript", help: "Verified degree names and dates", feeds: "cv.md › Education" },
  { key: "reference", label: "Reference letter", help: "Referee quotes, competency language", feeds: "Superpowers, Story bank leads" },
  { key: "ai-export", label: "AI assistant export", help: "Paste the prompt below into ChatGPT, Gemini or Claude; save its answer here", feeds: "Projects and proof points, skills, constraints, goals — every line a lead to confirm" },
  { key: "other", label: "Something else", help: "A bio, a portfolio page, old cover letters", feeds: "Wherever it has evidence" },
];

export interface IntakeTarget { section: string; field: string; page: string; pageLabel: string; sectionLabel: string; label: string; kind: FieldKind; help?: string; href: string }

/** Every field intake may propose for — the registry, flattened, with the page it lives on. */
export const INTAKE_TARGETS: IntakeTarget[] = SECTIONS.filter((s) => !s.storedIn && !s.noIntake).flatMap((s) => {
  const page = findPage(s.page)!;
  // A switch is the member's own choice, never proposed from documents.
  return s.fields.filter((f) => f.kind !== "switch").map((f) => ({ section: s.key, field: f.key, page: s.page, pageLabel: page.label, sectionLabel: s.label, label: f.label, kind: f.kind, help: f.help, href: sectionHref(page, s.key) }));
});
export const findTarget = (section: string, field: string) => INTAKE_TARGETS.find((t) => t.section === section && t.field === field);

/** The target list as the model sees it: one line per field, with the shape a value must take. */
export function targetsForPrompt(): string {
  return SECTIONS.filter((s) => !s.storedIn && !s.noIntake).map((s) => {
    const page = findPage(s.page)!;
    const fields = s.fields.filter((f) => f.kind !== "switch").map((f) => `  - ${s.key}.${f.key} — ${f.label} (${f.kind === "list" ? "list: one item per line" : f.kind === "textarea" ? "multi-line text" : "one line"})${f.help ? ` — ${f.help}` : ""}${f.limit ? ` — at most ${f.limit} characters` : ""}`).join("\n");
    return `${page.group === "search" ? "Search" : "Profile"} › ${page.label} › ${s.label}: ${s.ask}\n${fields}`;
  }).join("\n\n");
}

export type Confidence = "high" | "medium" | "low";
export interface Proposal {
  section: string;
  field: string;
  value: string;
  /** Which document it came from — the source annotation career-ops writes beside every addition. */
  source: string;
  confidence: Confidence;
  /** The model's note: a conflict with what's there, an inference, something to check. */
  note?: string;
}

/** career-ops' onboarding (modes/_onboarding.md Steps 2 and 5), as questions a document can't answer, each pointing at its section. */
export const INTAKE_QUESTIONS: { q: string; section: string; field: string; step: "basics" | "know-you" }[] = [
  { q: "Your full name, email and location", section: "contact", field: "name", step: "basics" },
  { q: "What roles are you targeting?", section: "roles", field: "role", step: "basics" },
  { q: "Your salary target range and its currency", section: "salary", field: "range", step: "basics" },
  { q: "The floor below which you walk away", section: "salary", field: "floor", step: "basics" },
  { q: "Where you'll be based, and your timezone", section: "location", field: "city", step: "basics" },
  { q: "Where you can already work without sponsorship", section: "work-rights", field: "authorizedIn", step: "basics" },
  { q: "What makes you unique — the superpower other candidates don't have?", section: "competencies", field: "competencies", step: "know-you" },
  { q: "Your best professional achievement — the one you'd lead with", section: "proof", field: "proof", step: "know-you" },
  { q: "Any deal-breakers? (no on-site, no startups under 20 people, no Java shops)", section: "boundaries", field: "never", step: "know-you" },
  { q: "What kind of work excites you — and what company stage suits you?", section: "company-type", field: "companyType", step: "know-you" },
  { q: "Why you're moving, and where you're heading", section: "story", field: "story", step: "know-you" },
  { q: "The role archetypes behind your title — what a company is buying when they hire you", section: "roles", field: "archetypes", step: "know-you" },
];

/** The onboarding questions still unanswered in this workbook. */
export function openQuestions(wb: Workbook | null | undefined) {
  return INTAKE_QUESTIONS.filter((x) => !(wb?.[x.section]?.[x.field] ?? "").trim()).map((x) => {
    const s = findSection(x.section)!; const page = findPage(s.page)!;
    return { ...x, sectionLabel: s.label, pageLabel: page.label, href: sectionHref(page, s.key) };
  });
}

export { PAGES };

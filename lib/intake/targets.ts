import { PAGES, SECTIONS, findPage, findSection, sectionHref, type FieldKind } from "@/lib/compass/sections";
import type { Workbook } from "@/lib/pipeline/types";

// Intake, the career-ops way (modes/intake.md + modes/_onboarding.md), laid over the profile and the
// materials: the member's documents become proposals for the registry's fields, one per field, and
// nothing is written without their confirmation. This file is the two tables that drive it —
// what intake may fill (every field of every section) and what career-ops' onboarding asks that a
// document can't answer (the questions, each pointing at the section that holds the answer).

export type SourceKind = "cv" | "linkedin" | "diploma" | "reference" | "ai-export" | "other" | "careerops-cv" | "careerops-digest" | "careerops-profile";
export interface SourceKindDef { key: SourceKind; label: string; help: string; feeds: string; verbatim?: { section: string; field: string } }
export const SOURCE_KINDS: SourceKindDef[] = [
  { key: "cv", label: "CV / résumé", help: ".pdf, .docx, .md or .txt", feeds: "cv.md, candidate, headline, superpowers, proof points, and Targets: primary role, a draft of your archetypes, level, locations" },
  { key: "linkedin", label: "LinkedIn export", help: "Profile → More → Save to PDF", feeds: "LinkedIn headline and About, skills, certifications, location, the LinkedIn URL" },
  { key: "diploma", label: "Diploma or transcript", help: "Verified degree names and dates", feeds: "cv.md › Education" },
  { key: "reference", label: "Reference letter", help: "Referee quotes, competency language", feeds: "Superpowers, Story bank leads" },
  { key: "ai-export", label: "AI assistant export", help: "Paste the prompt below into ChatGPT, Gemini or Claude; save its answer here", feeds: "Projects and proof points, skills, constraints, goals — every line a lead to confirm" },
  { key: "other", label: "Something else", help: "A bio, a portfolio page, old cover letters", feeds: "Wherever it has evidence" },
  // career-ops' own files. cv.md and article-digest.md ARE fields here, so they are copied as-is (no model rewrites
  // them); the model still reads them for the rest of the profile. _profile.md is split across the Targets fields.
  { key: "careerops-cv", label: "career-ops cv.md", help: "Your career-ops cv.md", feeds: "CV (copied as-is), plus candidate, headline and the Targets a CV shows", verbatim: { section: "master-cv", field: "cv" } },
  { key: "careerops-digest", label: "career-ops article-digest.md", help: "Your detailed proof points", feeds: "Article digest (copied as-is), plus one-line proof points and superpowers", verbatim: { section: "digest", field: "digest" } },
  { key: "careerops-profile", label: "career-ops _profile.md / archetypes", help: "Archetypes, framing, narrative, proof points", feeds: "Target roles (archetypes with their analog titles, adaptive framing), proof points, superpowers, exit narrative, level, location policy, negotiation scripts" },
];
export const findSourceKind = (key: string) => SOURCE_KINDS.find((k) => k.key === key);

/** career-ops' three primary files, in the order its modes read them — the import page's three slots. */
export const CAREEROPS_FILES: { kind: SourceKind; file: string; what: string }[] = [
  { kind: "careerops-cv", file: "cv.md", what: "Your CV. Copied as-is." },
  { kind: "careerops-digest", file: "article-digest.md", what: "Detailed proof per project. Copied as-is into Article digest." },
  { kind: "careerops-profile", file: "_profile.md", what: "Archetypes & proof points. Split into Target roles, framing and proof points." },
];

/** What a file's name says it is. career-ops' own file names first: "cv.md.docx" is the cv.md, not any CV. */
export function guessKind(name: string): SourceKind {
  if (/article[-_ ]?digest/i.test(name)) return "careerops-digest";
  if (/(^|[^a-z])_?profile\.md|archetype|proof[-_ ]?points/i.test(name)) return "careerops-profile";
  if (/(^|[^a-z])cv\.md/i.test(name)) return "careerops-cv";
  return /linkedin|profile/i.test(name) ? "linkedin" : /cv|resume|résumé|lebenslauf/i.test(name) ? "cv" : /diploma|transcript|degree|certificate/i.test(name) ? "diploma" : /reference|referee|recommendation/i.test(name) ? "reference" : /chatgpt|gemini|claude|export/i.test(name) ? "ai-export" : "other";
}

/**
 * The copied-as-is proposals: a career-ops cv.md or article-digest.md becomes its field word for word. Several digests
 * are joined in the order they were added; a second cv.md is ignored. Nothing is proposed when the field already
 * holds exactly that text.
 */
export function verbatimProposals(sources: { name: string; kind: SourceKind; text: string }[], current: Workbook | null | undefined): Proposal[] {
  const out: Proposal[] = [];
  for (const def of SOURCE_KINDS) {
    if (!def.verbatim) continue;
    const of = sources.filter((s) => s.kind === def.key && s.text.trim());
    if (of.length === 0) continue;
    const used = def.key === "careerops-cv" ? of.slice(0, 1) : of;
    const value = used.map((s) => s.text.trim()).join("\n\n");
    if ((current?.[def.verbatim.section]?.[def.verbatim.field] ?? "").trim() === value) continue;
    out.push({ ...def.verbatim, value, source: used.map((s) => s.name).join(" + "), confidence: "high", note: `Copied as-is from your career-ops ${def.key === "careerops-cv" ? "cv.md" : "article-digest.md"}${of.length > used.length ? " (only the first cv.md)" : ""}.` });
  }
  return out;
}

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
  { q: "What culture signals must a posting show? (remote-first, engineering-led, small teams)", section: "company-type", field: "culture", step: "know-you" },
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

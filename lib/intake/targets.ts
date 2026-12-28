import { PAGES, SECTIONS, findPage, findSection, sectionHref, type FieldKind } from "@/lib/compass/sections";
import type { Workbook } from "@/lib/pipeline/types";

// Intake, the career-ops way (modes/intake.md + modes/_onboarding.md), laid over the profile and the
// materials: the member's documents become proposals for the registry's fields, one per field, and
// nothing is written without their confirmation. This file is the two tables that drive it —
// what intake may fill (every field of every section) and what career-ops' onboarding asks that a
// document can't answer (the questions, each pointing at the section that holds the answer).

export type SourceKind = "cv" | "linkedin" | "diploma" | "reference" | "ai-export" | "other" | "careerops-cv" | "careerops-digest" | "careerops-profile" | "careerops-profile-yml" | "careerops-portals";
export interface SourceKindDef { key: SourceKind; label: string; help: string; feeds: string; verbatim?: { section: string; field: string } }
export const SOURCE_KINDS: SourceKindDef[] = [
  { key: "cv", label: "CV / résumé", help: ".pdf, .docx, .md or .txt", feeds: "cv.md, candidate, headline, superpowers, proof points, and Targets: primary role, a draft of your archetypes, level, locations" },
  { key: "linkedin", label: "LinkedIn export", help: "Profile → More → Save to PDF", feeds: "Skills, certifications, location, the LinkedIn URL" },
  { key: "diploma", label: "Diploma or transcript", help: "Verified degree names and dates", feeds: "cv.md › Education" },
  { key: "reference", label: "Reference letter", help: "Referee quotes, competency language", feeds: "Superpowers, Story bank leads" },
  { key: "ai-export", label: "AI assistant export", help: "Paste the prompt below into ChatGPT, Gemini or Claude; save its answer here", feeds: "Projects and proof points, skills, constraints, goals — every line a lead to confirm" },
  { key: "other", label: "Something else", help: "A bio, a portfolio page, old cover letters", feeds: "Wherever it has evidence" },
  // career-ops' own files. cv.md and article-digest.md ARE fields here, so they are copied as-is (no model rewrites
  // them); the model still reads them for the rest of the profile. _profile.md is split across the Targets fields.
  { key: "careerops-cv", label: "career-ops cv.md", help: "Your career-ops cv.md", feeds: "CV (copied as-is), plus candidate, headline and the Targets a CV shows", verbatim: { section: "master-cv", field: "cv" } },
  { key: "careerops-digest", label: "career-ops article-digest.md", help: "Your detailed proof points", feeds: "Article digest (copied as-is), plus one-line proof points and superpowers", verbatim: { section: "digest", field: "digest" } },
  { key: "careerops-profile", label: "career-ops _profile.md / archetypes", help: "Archetypes, framing, narrative, proof points", feeds: "Target roles (archetypes with their analog titles, adaptive framing), proof points, superpowers, exit narrative, level, location policy, negotiation scripts" },
  // Read field by field in the browser (lib/intake/yamlImport.ts), never by the model.
  { key: "careerops-profile-yml", label: "career-ops profile.yml", help: "Your config/profile.yml", feeds: "Narrative and Targets, key by key" },
  { key: "careerops-portals", label: "career-ops portals.yml", help: "Your portals.yml", feeds: "Target companies, key by key" },
];
/** The kinds read as YAML in the browser: mapped key by key, never sent to the model. */
export const YAML_KINDS: readonly SourceKind[] = ["careerops-profile-yml", "careerops-portals"];
export const findSourceKind = (key: string) => SOURCE_KINDS.find((k) => k.key === key);

export interface CareerOpsFile { kind: SourceKind; file: string; what: string; template?: string }
/** True North › Import: the profile and the search — profile.yml, _profile.md, portals.yml. */
export const PROFILE_FILES: CareerOpsFile[] = [
  { kind: "careerops-profile-yml", file: "profile.yml", what: "Fills Narrative and Targets, key by key.", template: "/templates/profile.yml" },
  { kind: "careerops-profile", file: "_profile.md", what: "Archetypes, framing & proof points. Fills only what profile.yml leaves empty." },
  { kind: "careerops-portals", file: "portals.yml", what: "Fills Target companies, key by key.", template: "/templates/portals.yml" },
];
/** Artefacts › Import: the source documents — cv.md and article-digest.md, both copied as-is. */
export const ARTEFACT_FILES: CareerOpsFile[] = [
  { kind: "careerops-cv", file: "cv.md", what: "Your CV. Copied as-is." },
  { kind: "careerops-digest", file: "article-digest.md", what: "Detailed proof per project. Copied as-is into Article digest." },
];
/** Every career-ops slot, on either import page. */
export const CAREEROPS_FILES: CareerOpsFile[] = [...PROFILE_FILES, ...ARTEFACT_FILES];

/** What a file's name says it is. career-ops' own file names first: "cv.md.docx" is the cv.md, not any CV. */
export function guessKind(name: string): SourceKind {
  if (/portals?\.ya?ml/i.test(name)) return "careerops-portals";
  if (/profile\.ya?ml/i.test(name)) return "careerops-profile-yml";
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
    out.push({ ...def.verbatim, value, source: used.map((s) => s.name).join(" + "), confidence: "high", note: `Copied as-is from your ${def.key === "careerops-cv" ? "cv.md" : "article-digest.md"}${of.length > used.length ? " (only the first cv.md)" : ""}.` });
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
/** Workplace & job type: never read out of a document by the model, but copied key by key from the member's own portals.yml. */
const YAML_ONLY_TARGETS: IntakeTarget[] = SECTIONS.filter((s) => s.key === "job-filters").flatMap((s) => {
  const page = findPage(s.page)!;
  return s.fields.map((f) => ({ section: s.key, field: f.key, page: s.page, pageLabel: page.label, sectionLabel: s.label, label: f.label, kind: f.kind, help: f.help, href: sectionHref(page, s.key) }));
});
/** Every field an import may show a proposal for: the model's targets plus the ones only a YAML file fills. */
export const IMPORT_TARGETS: IntakeTarget[] = [...INTAKE_TARGETS, ...YAML_ONLY_TARGETS];
export const findImportTarget = (section: string, field: string) => IMPORT_TARGETS.find((t) => t.section === section && t.field === field);

/**
 * Section descriptions as the import model reads them, where the on-screen `ask` has since been reworded. Kept word for
 * word so a copy change never changes what an import proposes.
 */
const PROMPT_ASK: Readonly<Record<string, string>> = {
  digest: "career-ops' article-digest.md — the detailed proof behind your proof points: per project or case study, the hero metrics with their before and after, the architecture, the key decisions and your role. The evaluation quotes it as evidence beside your CV, and for a project's numbers it wins over the CV; a tailored CV and cover letter may claim what it states. Proof points above stay the one-line summary the inbox triage reads.",
  language: "career-ops' language settings. Output language: what every report, letter, email, message and answer is written in, whatever the posting's language — English when empty. Markets: the job markets you are actively applying in; each adds that market's vocabulary and rules (benefits, contracts, legal terms) to the evaluation, cover letters and form answers. The first is primary.",
  "company-type": "career-ops' culture_screen.require: the culture signals a posting must show. The evaluation scores its Cultural signals dimension against them.",
  tracked: "career-ops' tracked_companies — the companies you'd take a call from, best first, each with its careers page so the scan can read it. A bare careers page or board URL works too. Until you save this list it holds the starter list, 40 companies from career-ops' defaults that the scan can read, mostly AI and tech: keep what fits, delete the rest, add your own.",
  "job-boards": "Boards that list many employers' roles — career-ops' job_boards, read by the same providers as your tracked companies. The scan reads up to 10 of them each time; their roles go through the same filters, scoring and inbox rule. Until you save this, career-ops' default is used.",
  "scan-filters": "career-ops' max_posting_age_days: how old a posting may be. The scan keeps roles from your Targets › Location (and roles with no location); this sets only the age. 45 days unless you set it.",
};

/** The target list as the model sees it: one line per field, with the shape a value must take. */
export function targetsForPrompt(): string {
  return SECTIONS.filter((s) => !s.storedIn && !s.noIntake).map((s) => {
    const page = findPage(s.page)!;
    const fields = s.fields.filter((f) => f.kind !== "switch").map((f) => `  - ${s.key}.${f.key} — ${f.label} (${f.kind === "list" ? "list: one item per line" : f.kind === "textarea" ? "multi-line text" : "one line"})${f.help ? ` — ${f.help}` : ""}${f.limit ? ` — at most ${f.limit} characters` : ""}`).join("\n");
    return `${page.group === "search" ? "Search" : "Profile"} › ${page.label} › ${s.label}: ${PROMPT_ASK[s.key] ?? s.ask}\n${fields}`;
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

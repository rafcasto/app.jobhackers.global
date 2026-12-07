import { LATEX_TEMPLATES } from "./careerops/latex/templates.generated";
import { PLACEHOLDER_RE, buildAwards, buildEducation, buildExperience, buildProjects, buildSkills } from "./careerops/latex/build-cv-latex.mjs";
import { escapeLatex, sanitizeUrl } from "./careerops/latex/latex-escape.mjs";
import { validatePayload } from "./careerops/latex/cv-payload-schema.mjs";
import { stripEmptySections } from "./careerops/latex/cv-sections-core.mjs";
import { applyPatches, buildManifest } from "./careerops/latex/latex-content.mjs";
import { latexPayloadFactHtml } from "./careerops/facts/cv-payload-facts.mjs";

// career-ops' LaTeX export, the deterministic half: build-cv-latex.mjs main() (validate the payload, drop empty
// sections, fill the template, refuse an unresolved placeholder) and patch-latex-content.mjs (refuse unknown, duplicate
// or stale slots, then apply). Upstream's own builders, escaping, schema and slot patcher do the work (vendored). What
// stays behind: the file handling and the TeX engine. The CV fact gate runs on `factSurface` (lib/pdf/factGate.ts) — the member downloads the
// .tex and compiles it (Overleaf, or tectonic locally).

export type LatexTemplate = "base" | "cjk";
export interface LatexPayload { [key: string]: unknown }
export interface LatexBuild { tex: string; warnings: string[]; /** lib/cv-payload-facts.mjs: the payload's records as the fact gate reads them (never rendered). */ factSurface: string; counts: { education: number; experience: number; projects: number; awards: number; skills: number; bullets: number } }

/** Scripts the base (pdfLaTeX) template can't set: upstream blocks CJK there and points to --template=cjk. */
export const hasCjk = (s: string) => /[぀-ヿ㐀-鿿가-힯]/.test(s);

export function renderLatexCv(payload: LatexPayload, o: { template?: LatexTemplate; format?: "a4" | "letter" } = {}): LatexBuild {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("The payload must be one JSON object.");
  const { errors, warnings } = validatePayload(payload, "tex") as { errors: string[]; warnings: string[] };
  if (errors.length) throw new Error(`Invalid CV payload: ${errors.join("; ")}`);
  let template: string = stripEmptySections(LATEX_TEMPLATES[o.template ?? "base"], payload, "tex");
  const factSurface = latexPayloadFactHtml(payload, template) as string;
  const p = payload as Record<string, any>; // upstream's untyped payload
  const emailUrl = sanitizeUrl(p.email?.url || "");
  const substitutions: Record<string, string> = {
    NAME: escapeLatex(p.name || ""),
    PAPER: o.format === "a4" ? "a4paper" : "letterpaper",
    CONTACT_LINE: escapeLatex(p.contact_line || ""),
    EMAIL_URL: emailUrl,
    EMAIL_DISPLAY: escapeLatex(p.email?.display || emailUrl),
    LINKEDIN_URL: sanitizeUrl(p.linkedin?.url || ""),
    LINKEDIN_DISPLAY: escapeLatex(p.linkedin?.display || ""),
    GITHUB_URL: sanitizeUrl(p.github?.url || ""),
    GITHUB_DISPLAY: escapeLatex(p.github?.display || ""),
    EDUCATION: buildEducation(p.education),
    EXPERIENCE: buildExperience(p.experience),
    PROJECTS: buildProjects(p.projects),
    AWARDS: buildAwards(p.awards),
    SKILLS: buildSkills(p.skills),
  };
  // upstream: a replacer function, so `$'` in a bullet is inserted literally rather than read as a match reference.
  for (const [key, value] of Object.entries(substitutions)) template = template.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), () => value);
  const unresolved = template.match(PLACEHOLDER_RE);
  if (unresolved) throw new Error(`Unresolved placeholders: ${[...new Set(unresolved)].join(", ")}`);
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const bullets = [...arr(p.experience), ...arr(p.projects)].reduce((n: number, e: { bullets?: unknown }) => n + arr(e?.bullets).length, 0);
  return { tex: template, warnings, factSurface, counts: { education: arr(p.education).length, experience: arr(p.experience).length, projects: arr(p.projects).length, awards: arr(p.awards).length, skills: arr(p.skills).length, bullets } };
}

export interface TexSlot { id: string; kind: string; text: string; span: { start: number; end: number } }
export interface TexManifest { supported: boolean; family?: string; slots: TexSlot[]; error?: string; hint?: string }

/** extract-latex-content.mjs: the editable prose slots of a user-owned .tex, or why it isn't supported. */
export function texManifest(name: string, tex: string): TexManifest { return buildManifest(name, tex) as TexManifest; }

/** patch-latex-content.mjs: every check, then upstream's applyPatches (which escapes the plain-text patches). */
export function patchTex(name: string, tex: string, slots: TexSlot[], patches: { id: string; text: string }[]): string {
  if (slots.length === 0) throw new Error("No slots to patch — read the .tex again.");
  if (new Set(slots.map((s) => s.id)).size !== slots.length) throw new Error("Duplicate slot ids; read the .tex again.");
  const missing = patches.filter((p) => !slots.some((s) => s.id === p.id));
  if (missing.length) throw new Error(`Unknown patch ids: ${missing.map((p) => p.id).join(", ")}`);
  const current = texManifest(name, tex).slots;
  const stale = patches.filter((p) => {
    const slot = slots.find((s) => s.id === p.id)!, now = current.find((s) => s.id === p.id);
    return !now || now.text !== slot.text || now.kind !== slot.kind || now.span.start !== slot.span.start || now.span.end !== slot.span.end;
  });
  if (stale.length) throw new Error(`Stale patch slots: ${stale.map((p) => p.id).join(", ")}. The source changed; read it again.`);
  return applyPatches(tex, patches, slots) as string;
}

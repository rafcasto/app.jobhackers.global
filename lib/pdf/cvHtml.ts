// career-ops' build-cv-html.mjs, in TypeScript: the JSON Input Schema of modes/pdf.md filled into templates/cv-template.html
// through its sections/*.html partials (both vendored verbatim in lib/modes/careerops/upstream.generated.ts). The builder
// owns every tag, class and the HTML escaping; the model only ever emits the compact payload. Pure: no I/O, runs in the
// browser (the preview) and on the server (the render). Also here: the newest-first guard (cv-experience-order.mjs), the
// `**bold**` → <strong> step and the @page rule generate-pdf.mjs adds before Chromium prints.

import { CV_SECTION_PARTIALS, CV_TEMPLATE_HTML } from "../modes/careerops/upstream.generated";

// ---- The payload (modes/pdf.md → JSON Input Schema) ----

export type PageFormat = "a4" | "letter";
export interface CvLink { url: string; display?: string }
export interface CvCandidate { name?: string; title?: string; phone?: string; email?: string; linkedin?: CvLink; github?: CvLink; portfolio?: CvLink; location?: string; photo?: string; photo_style?: string }
export interface CvExperience { company: string; role: string; location?: string; context?: string; dates?: string; period?: string; bullets?: string[] }
export interface CvProject { name: string; url?: string; badge?: string; tech?: string; description?: string; bullets?: string[] }
export interface CvEducation { title: string; org?: string; location?: string; year?: string | number; description?: string }
export interface CvCredential { title: string; org?: string; year?: string | number }
export interface CvSkills { category?: string; items: string | string[] }
export interface CvPayload {
  lang?: string; page_format?: string; country?: string;
  candidate?: CvCandidate;
  sections?: Partial<Record<SectionName, string>>;
  summary?: string; competencies?: string[]; experience?: CvExperience[]; projects?: CvProject[]; education?: CvEducation[];
  certifications?: CvCredential[]; awards?: CvCredential[]; interests?: string[]; skills?: CvSkills[]; consent?: string;
}
type SectionName = "summary" | "competencies" | "experience" | "projects" | "education" | "certifications" | "awards" | "interests" | "skills";

const DEFAULT_SECTION_TITLES: Record<SectionName, string> = {
  summary: "Professional Summary", competencies: "Core Competencies", experience: "Work Experience", projects: "Projects", education: "Education",
  certifications: "Certifications", awards: "Awards & Honors", interests: "Interests", skills: "Skills",
};
export const PAGE_WIDTHS: Record<PageFormat, string> = { a4: "210mm", letter: "8.5in" };
const PAGE_CSS_SIZE: Record<PageFormat, string> = { a4: "A4", letter: "Letter" };
const PDF_PAGE_MARGIN = "0.6in";
/** Countries whose primary sheet is US Letter (lib/page-format.mjs → LETTER_COUNTRIES); everything else prints A4. */
export const LETTER_COUNTRIES = new Set(["BZ", "CA", "CL", "CO", "CR", "GT", "MX", "NI", "PA", "PH", "PR", "SV", "US", "VE"]);
export function normalizePageFormat(v: unknown): PageFormat | null { const s = typeof v === "string" ? v.trim().toLowerCase() : ""; return s === "a4" || s === "letter" ? s : null; }
export function pageFormatFor(format: unknown, country: unknown): PageFormat {
  return normalizePageFormat(format) ?? (typeof country === "string" && LETTER_COUNTRIES.has(country.trim().toUpperCase()) ? "letter" : "a4");
}

// ---- Validation (lib/cv-payload-schema.mjs, the html contract) ----

const SPECS: Record<string, { required: string[]; known: string[]; rules?: Record<string, (v: unknown) => boolean> }> = {
  experience: { required: ["company", "role"], known: ["company", "role", "location", "context", "dates", "period", "bullets"] },
  projects: { required: ["name"], known: ["name", "badge", "description", "bullets", "tech", "url"] },
  education: { required: ["title"], known: ["title", "org", "location", "year", "description"] },
  certifications: { required: ["title"], known: ["title", "org", "year"] },
  awards: { required: ["title"], known: ["title", "org", "year"] },
  skills: { required: ["items"], known: ["category", "items"], rules: { items: hasRenderableItems } },
};
/** The template's language rules key on exact codes (`html[lang="zh-CN"]`, `zh-TW`, `ja`, `ko`, `ar`): other spellings
 *  of the same language (`zh-Hans`, `zh-cn`, `zh-Hant`, `ja-JP`, `ko-KR`) are brought to those codes so the CJK / RTL
 *  typography applies. Anything else as given. (An app-side addition: build-cv-html.mjs passes `lang` through.) */
export function cvLang(lang: string | undefined | null): string {
  const l = (lang ?? "").trim();
  if (!l) return "en";
  const low = l.toLowerCase();
  if (low === "zh" || low === "zh-cn" || low === "zh-hans" || low === "zh-hans-cn" || low === "zh-sg") return "zh-CN";
  if (low === "zh-tw" || low === "zh-hant" || low.startsWith("zh-hant-") || low === "zh-hk" || low === "zh-mo") return "zh-TW";
  if (low === "ja" || low.startsWith("ja-")) return "ja";
  if (low === "ko" || low.startsWith("ko-")) return "ko";
  if (low === "ar" || low.startsWith("ar-")) return "ar";
  return l;
}

const KNOWN_ROOT_KEYS = ["lang", "page_format", "country", "candidate", "sections", "summary", "competencies", "experience", "projects", "education", "certifications", "awards", "interests", "skills", "consent"];

export function hasText(v: unknown): boolean { return typeof v === "string" && v.trim() !== ""; }
export function hasRenderableItems(v: unknown): boolean { return Array.isArray(v) ? v.length > 0 && v.every(hasText) : hasText(v); }
function fieldPresent(entry: Record<string, unknown>, field: string, spec: (typeof SPECS)[string]): boolean { return (spec.rules?.[field] ?? hasText)(entry[field]); }
function hasRequiredFields(entry: unknown, section: string): boolean {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
  const spec = SPECS[section];
  return !spec || spec.required.every((f) => fieldPresent(entry as Record<string, unknown>, f, spec));
}
function populatedContent(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `${v.length} entr${v.length > 1 ? "ies" : "y"}` : "";
  if (v && typeof v === "object") return Object.keys(v).length ? "its content" : "";
  if (v == null) return "";
  return typeof v === "string" ? (v.trim() ? "its content" : "") : "its content";
}

/** Errors are fatal (do not render); warnings name keys the builder ignores. */
export function validatePayload(payload: unknown): { errors: string[]; warnings: string[] } {
  const errors: string[] = [], warnings: string[] = [];
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) { errors.push(`expected the CV payload to be an object, got ${Array.isArray(payload) ? "an array" : payload === null ? "null" : typeof payload}`); return { errors, warnings }; }
  const p = payload as Record<string, unknown>;
  const plural = (l: string[]) => (l.length > 1 ? "s" : "");
  for (const [section, spec] of Object.entries(SPECS)) {
    const entries = p[section];
    if (entries == null) continue;
    if (!Array.isArray(entries)) { errors.push(`${section}: expected an array, got ${typeof entries}`); continue; }
    entries.forEach((entry, i) => {
      const where = `${section}[${i}]`;
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) { errors.push(`${where}: expected an object with keys ${spec.known.join(", ")}`); return; }
      const e = entry as Record<string, unknown>;
      const missing = spec.required.filter((f) => !fieldPresent(e, f, spec));
      const unknown = Object.keys(e).filter((k) => !spec.known.includes(k));
      if (missing.length) errors.push(`${where}: missing required field${plural(missing)} ${missing.join(", ")}${unknown.length ? ` — unrecognised key${plural(unknown)} present: ${unknown.join(", ")}` : ""} (known keys: ${spec.known.join(", ")})`);
      else if (unknown.length) warnings.push(`${where}: unrecognised key${plural(unknown)} ${unknown.join(", ")} will be ignored (known keys: ${spec.known.join(", ")})`);
    });
  }
  for (const key of Object.keys(p)) {
    if (KNOWN_ROOT_KEYS.includes(key)) continue;
    const what = populatedContent(p[key]);
    if (!what) continue;
    const near = KNOWN_ROOT_KEYS.filter((k) => k.startsWith(key.slice(0, 4)) || key.startsWith(k.slice(0, 4)));
    warnings.push(`${key}: not a section the html builder reads, so ${what} will not appear in the output${near.length ? ` — did you mean ${near.join(" or ")}?` : ""}`);
  }
  if (!hasText((p.candidate as CvCandidate | undefined)?.name)) errors.push("candidate.name is required");
  return { errors, warnings };
}

// ---- Escaping and URLs ----

export function escapeHtml(text: unknown): string {
  if (text === null || text === undefined || typeof text === "object") return "";
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");
}
export function normalizeUrl(url: unknown): string {
  if (typeof url !== "string") return "";
  let u = url.trim();
  if (!u) return "";
  const lower = u.toLowerCase();
  if (!["mailto:", "tel:", "http:", "https:"].some((s) => lower.startsWith(s))) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return "";
    u = u.includes("@") && !u.includes("/") ? `mailto:${u}` : `https://${u}`;
  }
  return u;
}
const sanitizeUrl = (url: unknown) => escapeHtml(normalizeUrl(url));
const IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
function sanitizeImageSrc(src: unknown): string {
  if (typeof src !== "string") return "";
  const v = src.trim();
  if (IMAGE_DATA_URL_RE.test(v)) return escapeHtml(v);
  if (/^https?:\/\//i.test(v)) return sanitizeUrl(v);
  return "";
}
const joinItems = (items: unknown) => (Array.isArray(items) ? items.join(", ") : typeof items === "string" ? items : "");

// ---- Template tokens and partials ----

function* templateTokens(source: string): Generator<{ start: number; end: number; key: string }> {
  let start = source.indexOf("{{");
  while (start !== -1) {
    const firstClose = source.indexOf("}}", start + 2);
    if (firstClose === -1) return;
    let end = firstClose + 2, depth = 0;
    for (let i = start + 2; i < source.length - 1; i++) {
      if (source[i] === "{") depth++;
      if (source[i] !== "}") continue;
      if (depth > 0) depth--;
      else if (source[i + 1] === "}") { end = i + 2; break; }
    }
    yield { start, end, key: source.slice(start + 2, end - 2) };
    start = source.indexOf("{{", end);
  }
}
function fillTemplateTokens(source: string, fields: Record<string, string>): string {
  let out = "", offset = 0;
  for (const { start, end, key } of templateTokens(source)) {
    if (!Object.hasOwn(fields, key)) continue;
    out += source.slice(offset, start) + fields[key];
    offset = end;
  }
  return out + source.slice(offset);
}

interface Partial_ { entryTemplate: string; blocks: Map<string, { present: string; absent: string }> }
function parsePartial(source: string): Partial_ {
  const zone = /<!--ENTRY-->([\s\S]*?)<!--\/ENTRY-->/.exec(source);
  if (!zone) throw new Error("Malformed partial: missing <!--ENTRY-->...<!--/ENTRY--> tags");
  const entryZone = zone[1];
  const blockRe = /<!--([A-Z][A-Z0-9_]+)-->([\s\S]*?)<!--\/\1-->/g;
  const definitions = new Map<string, string>(); const definitionStrings: string[] = [];
  for (const m of entryZone.matchAll(blockRe)) { if (m[1] === "ENTRY") continue; definitionStrings.push(m[0]); definitions.set(m[1], m[2]); }
  const blocks = new Map<string, { present: string; absent: string }>();
  for (const [name, content] of definitions) if (!name.endsWith("_EMPTY")) blocks.set(name, { ...(blocks.get(name) ?? { present: "", absent: "" }), present: content });
  for (const [name, content] of definitions) {
    if (!name.endsWith("_EMPTY")) continue;
    const stem = name.slice(0, -"_EMPTY".length);
    const base = definitions.has(`${stem}_BLOCK`) ? `${stem}_BLOCK` : stem;
    blocks.set(base, { ...(blocks.get(base) ?? { present: "", absent: "" }), absent: content });
  }
  let entryTemplate = entryZone;
  for (const def of definitionStrings) entryTemplate = entryTemplate.split(def).join("");
  return { entryTemplate: entryTemplate.trim(), blocks };
}
type BlockValues = Map<string, { value: string; present: boolean }>;
function fillEntry({ entryTemplate, blocks }: Partial_, fields: Record<string, string>, blockValues: BlockValues | null): string {
  let out = entryTemplate;
  if (blockValues) for (const [name, { value, present }] of blockValues) {
    const block = blocks.get(name);
    if (!block) continue;
    const scalarKey = name.endsWith("_BLOCK") ? name.slice(0, -6) : name;
    out = fillTemplateTokens(out, { [name]: present ? fillTemplateTokens(block.present, { [name]: value, [scalarKey]: value }) : block.absent });
  }
  return fillTemplateTokens(out, fields);
}
let PARTIALS: Map<string, Partial_> | null = null;
function partials(): Map<string, Partial_> {
  if (!PARTIALS) PARTIALS = new Map(Object.entries(CV_SECTION_PARTIALS).map(([name, src]) => [name, parsePartial(src)]));
  return PARTIALS;
}
const partial = (name: string): Partial_ => { const p = partials().get(name); if (!p) throw new Error(`No section partial for ${name}`); return p; };

// ---- Section builders (the partial path — the base template ships a partial for every list section) ----

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
function buildCompetencies(entries: unknown): string {
  return list<string>(entries).filter(Boolean).map((tag) => fillEntry(partial("competencies"), { TAG: escapeHtml(String(tag)) }, null)).join("\n      ");
}
function buildExperience(entries: unknown): string {
  return list<CvExperience>(entries).filter((e) => hasRequiredFields(e, "experience")).map((e) => {
    const bullets = list<string>(e.bullets).filter(Boolean).map((b) => `<li>${escapeHtml(b)}</li>`).join("\n    ");
    const blockValues: BlockValues = new Map([
      ["LOCATION_BLOCK", { value: escapeHtml(e.location || ""), present: Boolean(e.location) }],
      ["CONTEXT_BLOCK", { value: escapeHtml(e.context || ""), present: Boolean(e.context) }],
    ]);
    return fillEntry(partial("experience"), { COMPANY: escapeHtml(e.company || ""), PERIOD: escapeHtml(e.dates || e.period || ""), ROLE: escapeHtml(e.role || ""), LOCATION: escapeHtml(e.location || ""), CONTEXT: escapeHtml(e.context || ""), BULLETS: bullets }, blockValues);
  }).join("\n  ");
}
function buildProjects(entries: unknown): string {
  const p = partial("projects");
  return list<CvProject>(entries).filter((e) => hasRequiredFields(e, "projects")).map((e) => {
    const descText = e.description || list<string>(e.bullets).filter(Boolean).join(" ");
    const blockValues: BlockValues = new Map([
      ["BADGE_BLOCK", { value: escapeHtml(e.badge || ""), present: Boolean(e.badge) }],
      ["DESC_BLOCK", { value: escapeHtml(descText), present: Boolean(descText) }],
      ["TECH_BLOCK", { value: escapeHtml(e.tech || ""), present: Boolean(e.tech) }],
    ]);
    const nameText = escapeHtml(e.name || ""), url = sanitizeUrl(e.url);
    const nameHtml = url ? `<a href="${url}">${nameText}</a>` : nameText;
    // 2+ bullets and no description: one DESC_BLOCK per bullet, as experience renders one <li> per bullet.
    let entry = p;
    const multi = !e.description ? list<string>(e.bullets).filter(Boolean) : [];
    const descBlock = p.blocks.get("DESC_BLOCK");
    if (multi.length > 1 && descBlock) {
      const present = multi.map((b) => { const v = escapeHtml(b); return fillTemplateTokens(descBlock.present, { DESC_BLOCK: v, DESC: v }); }).join("\n  ");
      const blocks = new Map(p.blocks); blocks.set("DESC_BLOCK", { ...descBlock, present });
      entry = { entryTemplate: p.entryTemplate, blocks };
    }
    return fillEntry(entry, { NAME: nameHtml, BADGE: escapeHtml(e.badge || ""), DESC: escapeHtml(descText), TECH: escapeHtml(e.tech || "") }, blockValues);
  }).join("\n  ");
}
function buildEducation(entries: unknown): string {
  return list<CvEducation>(entries).filter((e) => hasRequiredFields(e, "education")).map((e) => {
    const blockValues: BlockValues = new Map([
      ["ORG_BLOCK", { value: escapeHtml(e.org || ""), present: Boolean(e.org) }],
      ["LOCATION_BLOCK", { value: escapeHtml(e.location || ""), present: Boolean(e.location) }],
      ["DESC_BLOCK", { value: escapeHtml(e.description || ""), present: Boolean(e.description) }],
    ]);
    return fillEntry(partial("education"), { TITLE: escapeHtml(e.title || ""), ORG: escapeHtml(e.org || ""), LOCATION: escapeHtml(e.location || ""), YEAR: escapeHtml(e.year ?? ""), DESC: escapeHtml(e.description || "") }, blockValues);
  }).join("\n  ");
}
function buildCredentials(entries: unknown, section: "certifications" | "awards"): string {
  return list<CvCredential>(entries).filter((e) => hasRequiredFields(e, section)).map((e) => {
    // An absent field resolves to the partial's _EMPTY fallback — an empty span keeps the table cells aligned.
    const blockValues: BlockValues = new Map([
      ["ORG_BLOCK", { value: escapeHtml(e.org || ""), present: Boolean(e.org) }],
      ["YEAR_BLOCK", { value: escapeHtml(e.year ?? ""), present: Boolean(e.year) }],
    ]);
    return fillEntry(partial(section), { TITLE: escapeHtml(e.title || ""), ORG: escapeHtml(e.org || ""), YEAR: escapeHtml(e.year ?? "") }, blockValues);
  }).join("\n    ");
}
function buildInterests(items: unknown): string {
  return list<string>(items).filter(Boolean).map(String).map((item, i) => (i === 0 ? item : item.charAt(0).toLowerCase() + item.slice(1))).map(escapeHtml).join(", ");
}
function buildSkills(categories: unknown): string {
  const kept = list<CvSkills>(categories).filter((c) => hasRequiredFields(c, "skills"));
  if (kept.length === 0) return "";
  const items = kept.map((c) => fillEntry(partial("skills"), { CATEGORY: escapeHtml(c.category || ""), ITEMS_TEXT: escapeHtml(joinItems(c.items)) }, new Map([["CATEGORY_BLOCK", { value: escapeHtml(c.category || ""), present: Boolean(c.category) }]]))).join("\n");
  return `<div class="skills-grid">\n${items}\n  </div>`;
}
/** The contact row is rebuilt as a unit: an absent optional field drops its item, and the CSS draws the separators. */
function buildContactRow(c: CvCandidate): string {
  const items: string[] = [];
  if (c.phone) items.push(`<a href="${sanitizeUrl(`tel:${String(c.phone).replace(/\s+/g, "")}`)}">${escapeHtml(c.phone)}</a>`);
  if (c.email) items.push(`<a href="${sanitizeUrl(`mailto:${c.email}`)}">${escapeHtml(c.email)}</a>`);
  if (c.linkedin?.url) items.push(`<a href="${sanitizeUrl(c.linkedin.url)}">${escapeHtml(c.linkedin.display || c.linkedin.url)}</a>`);
  if (c.github?.url) { const href = sanitizeUrl(c.github.url); if (href) items.push(`<a href="${href}">${escapeHtml(c.github.display || c.github.url)}</a>`); }
  if (c.portfolio?.url) items.push(`<a href="${sanitizeUrl(c.portfolio.url)}">${escapeHtml(c.portfolio.display || c.portfolio.url)}</a>`);
  if (c.location) items.push(`<span>${escapeHtml(c.location)}</span>`);
  return `<div class="contact-row">\n      ${items.join("\n      ")}\n    </div>`;
}
const PHOTO_STYLES = new Set(["rounded", "circle", "square"]);
function buildPhoto(c: CvCandidate): string {
  const src = sanitizeImageSrc(c.photo);
  if (!src) return "";
  const style = c.photo_style && PHOTO_STYLES.has(c.photo_style) ? c.photo_style : "rounded";
  return `<img class="cv-photo cv-photo--${style}" src="${src}" alt="${escapeHtml(c.name || "")}">`;
}
function buildTitle(c: CvCandidate): string { const t = c.title != null ? String(c.title).trim() : ""; return t ? `<div class="header-title">${escapeHtml(t)}</div>` : ""; }

// ---- Optional-section stripping (cv-sections-core.mjs, the html patterns) ----

const HTML_BOUNDARY = String.raw`(?=<!--\s+[A-Z][A-Z ]*-->|$)`;
const HTML_END_SENTINEL = String.raw`(?=<!--\s+[A-Z][A-Z ]*-->)`;
const HTML_SECTION_ONLY = String.raw`(?=<!--\s+(?!END\s*-->)[A-Z][A-Z ]*-->)`;
const PATTERNS: Record<SectionName, RegExp> = {
  summary: new RegExp(String.raw`<!--\s+PROFESSIONAL SUMMARY\s+-->[\s\S]*?` + HTML_SECTION_ONLY),
  competencies: new RegExp(String.raw`<!--\s+CORE COMPETENCIES\s+-->[\s\S]*?` + HTML_BOUNDARY),
  experience: new RegExp(String.raw`<!--\s+WORK EXPERIENCE\s+-->[\s\S]*?` + HTML_BOUNDARY),
  projects: new RegExp(String.raw`<!--\s+PROJECTS\s+-->[\s\S]*?` + HTML_BOUNDARY),
  education: new RegExp(String.raw`<!--\s+EDUCATION\s+-->[\s\S]*?` + HTML_BOUNDARY),
  certifications: new RegExp(String.raw`<!--\s+CERTIFICATIONS\s+-->[\s\S]*?` + HTML_BOUNDARY),
  awards: new RegExp(String.raw`<!--\s+AWARDS\s+-->[\s\S]*?` + HTML_BOUNDARY),
  skills: new RegExp(String.raw`<!--\s+SKILLS\s+-->[\s\S]*?` + HTML_END_SENTINEL),
  interests: new RegExp(String.raw`<!--\s+INTERESTS\s+-->[\s\S]*?` + HTML_BOUNDARY),
};
function isEmptySection(payload: CvPayload, section: SectionName): boolean {
  const v = (payload as Record<string, unknown>)[section];
  if (Array.isArray(v)) return v.length === 0;
  if (section === "summary") return v == null || typeof v === "object" || String(v).trim() === "";
  return true;
}
function stripEmptySections(template: string, payload: CvPayload): string {
  let out = template;
  for (const section of Object.keys(PATTERNS) as SectionName[]) if (isEmptySection(payload, section)) out = out.replace(PATTERNS[section], "");
  return out;
}

// ---- The render ----

const CONTACT_ROW_RE = /<div class="contact-row">[\s\S]*?<\/div>/;
const TITLE_BLOCK_RE = /\n([ \t]*)\{\{TITLE_BLOCK\}\}/g;

function checkTemplateTokens(source: string, isResolved: (t: { start: number; key: string }) => boolean = () => false): void {
  const unresolved = new Set<string>();
  for (const token of templateTokens(source)) if (!isResolved(token)) unresolved.add(source.slice(token.start, token.end));
  if (unresolved.size) throw new Error(`Unresolved placeholders: ${[...unresolved].join(", ")}`);
}

/** The @page rule generate-pdf.mjs injects last: the sheet, with the template's own --page-margin. */
export function injectPrintPageCss(html: string, format: PageFormat): string {
  const style = `<style id="career-ops-page-setup">\n@page { size: ${PAGE_CSS_SIZE[format]}; margin: var(--page-margin, ${PDF_PAGE_MARGIN}); }\n</style>`;
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, () => `${style}\n</head>`) : `${style}\n${html}`;
}

/** `**…**` → <strong> after escaping (generate-pdf.mjs's ATS normalization): a literal <script> inside a bold span stays escaped. */
export function markdownBold(html: string): string { return html.replace(/\*\*([^*]+?)\*\*/g, (_, inner: string) => `<strong>${inner}</strong>`); }

/**
 * The payload filled into career-ops' cv-template.html — the complete document Chromium prints. Throws on an invalid
 * payload or an unresolved placeholder, so a malformed payload fails loudly instead of shipping a broken CV.
 */
export function renderCvHtml(payload: CvPayload, opts: { format?: PageFormat } = {}): { html: string; format: PageFormat; warnings: string[] } {
  const { errors, warnings } = validatePayload(payload);
  if (errors.length) throw new Error(`Invalid CV payload:\n- ${errors.join("\n- ")}`);
  const format = opts.format ?? pageFormatFor(payload.page_format, payload.country);
  const titles = { ...DEFAULT_SECTION_TITLES, ...(payload.sections ?? {}) };
  const candidate = payload.candidate ?? {};
  const substitutions: Record<string, string> = {
    LANG: escapeHtml(cvLang(payload.lang)), PAGE_WIDTH: PAGE_WIDTHS[format], NAME: escapeHtml(candidate.name || ""),
    SECTION_SUMMARY: escapeHtml(titles.summary), SUMMARY_TEXT: escapeHtml(payload.summary),
    SECTION_COMPETENCIES: escapeHtml(titles.competencies), COMPETENCIES: buildCompetencies(payload.competencies),
    SECTION_EXPERIENCE: escapeHtml(titles.experience), EXPERIENCE: buildExperience(payload.experience),
    SECTION_PROJECTS: escapeHtml(titles.projects), PROJECTS: buildProjects(payload.projects),
    SECTION_EDUCATION: escapeHtml(titles.education), EDUCATION: buildEducation(payload.education),
    SECTION_CERTIFICATIONS: escapeHtml(titles.certifications), CERTIFICATIONS: buildCredentials(payload.certifications, "certifications"),
    SECTION_AWARDS: escapeHtml(titles.awards), AWARDS: buildCredentials(payload.awards, "awards"),
    SECTION_INTERESTS: escapeHtml(titles.interests), INTERESTS: buildInterests(payload.interests),
    SECTION_SKILLS: escapeHtml(titles.skills), SKILLS: buildSkills(payload.skills),
    CONSENT: escapeHtml((payload.consent || "").trim()), PHOTO: buildPhoto(candidate),
  };
  const template = CV_TEMPLATE_HTML;
  const source = template.replace(CONTACT_ROW_RE, "");
  const titleSlots = new Set(Array.from(source.matchAll(TITLE_BLOCK_RE), (m) => (m.index ?? 0) + 1 + m[1].length));
  checkTemplateTokens(source, ({ start, key }) => Object.hasOwn(substitutions, key) || titleSlots.has(start));
  let html = template.replace(CONTACT_ROW_RE, () => buildContactRow(candidate));
  const titleBlock = buildTitle(candidate);
  html = html.replace(TITLE_BLOCK_RE, (_, indent: string) => (titleBlock ? `\n${indent}${titleBlock}` : ""));
  html = stripEmptySections(html, payload);
  html = fillTemplateTokens(html, substitutions);
  checkTemplateTokens(html);
  return { html: injectPrintPageCss(markdownBold(html), format), format, warnings };
}

// ---- The newest-first guard (cv-experience-order.mjs) ----

const MONTHS = new Map([["jan", 1], ["feb", 2], ["mar", 3], ["apr", 4], ["may", 5], ["jun", 6], ["jul", 7], ["aug", 8], ["sep", 9], ["oct", 10], ["nov", 11], ["dec", 12]]);
/** The start of a rendered period ("Jan 2021 - Apr 2022", "09/2021 - 04/2022", "2005 - 2008"); null when no year is found. */
export function parseExperienceStart(period: unknown): { year: number; month: number | null } | null {
  if (typeof period !== "string") return null;
  const text = period.replace(/&(?:[nm]dash|#821[12]|#x201[34]);/gi, "-").replace(/&(?:[a-z]+|#\d+|#x[0-9a-f]+);/gi, " ").trim();
  const year = text.match(/\b(19|20)\d{2}\b/);
  if (!year || year.index === undefined) return null;
  const before = text.slice(0, year.index);
  const range = before.match(/\b([a-z]{3})[a-z]*\.?\s*(?:[-–—]|\bto\b)\s*([a-z]+)\.?,?\s*$/i);
  const month = range ?? before.match(/\b([a-z]{3})[a-z]*\.?,?\s*$/i);
  const first = month ? (MONTHS.get(month[1].toLowerCase()) ?? null) : null;
  const last = range ? (MONTHS.get(range[2].slice(0, 3).toLowerCase()) ?? null) : null;
  const crossed = first !== null && last !== null && first > last;
  return { year: Number(year[0]) - (crossed ? 1 : 0), month: first ?? numericMonth(before, text.slice(year.index + year[0].length)) };
}
function numericMonth(before: string, after: string): number | null {
  const monthFirst = before.match(/(?<![\d/.-])(0?[1-9]|1[0-2])[/.-]$/);
  if (monthFirst) return Number(monthFirst[1]);
  if (/\d[/.-]$/.test(before)) return null;
  const yearFirst = after.match(/^[/.-](0?[1-9]|1[0-2])(?!\d)/);
  return yearFirst ? Number(yearFirst[1]) : null;
}
const startsLater = (a: { year: number; month: number | null }, b: { year: number; month: number | null }) => (a.year !== b.year ? a.year > b.year : a.month !== null && b.month !== null && a.month > b.month);

/**
 * Work Experience must be newest-first: promoting "the most relevant role" is a functional-resume technique that buries
 * the latest title and reads as concealment. Returns the problem, or null when the order holds (or cannot be read).
 */
export function experienceOrderProblem(html: string): string | null {
  const entries: { shown: string; start: { year: number; month: number | null } }[] = [];
  for (const m of html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bclass=["'][^"']*\bjob-period\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/gi)) {
    let text = m[2], prev: string;
    do { prev = text; text = text.replace(/<[^>]*>/g, ""); } while (text !== prev);
    const raw = text.replace(/\s+/g, " ").trim();
    const start = parseExperienceStart(raw);
    if (start) entries.push({ shown: raw.length > 60 ? `${raw.slice(0, 59)}…` : raw, start });
  }
  for (let i = 1; i < entries.length; i++) {
    if (startsLater(entries[i].start, entries[i - 1].start)) {
      return `CV work experience is not in reverse-chronological order: "${entries[i].shown}" appears after "${entries[i - 1].shown}" but starts later. Rendered order: ${entries.map((e) => e.shown).join(" -> ")}. Tailor via the summary, competencies, and bullet selection — not by reordering roles.`;
    }
  }
  return null;
}

/** career-ops' legacy output stem for a CV with no report number: cv-{candidate}-{company}-{YYYY-MM-DD}. */
export function cvFileStem(candidate: string, company: string, date: string): string {
  const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `cv-${slug(candidate) || "candidate"}-${slug(company) || "company"}-${date}`;
}

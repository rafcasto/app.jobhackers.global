import { keywordCount } from "./keywords";
import type { CvPayload } from "../pdf/cvHtml";

// career-ops' CV Studio (web /pipeline/[n]/cv-studio, web/src/lib/cv-studio/studio.mjs) on the portal's tailored CV:
// each tailored bullet is paired with the cv.md bullet it was most likely rewritten from (word-set Jaccard, greedy,
// floor 0.3 — upstream's alignBullets, verbatim in logic), marked same / edited / new, and the member chooses per
// bullet: the tailored wording, the original, or their own; hides or shows it; adds back what the tailor dropped. The
// one-page preset and the conservative tone are upstream's. Upstream reads the tailored HTML; here the tailored CV is
// the PDF payload, so the edits apply to it. Edits are bound to the payload they were made against (sourceHash): a
// regenerated CV never inherits edits pointing at bullets it no longer has.

export const MATCH_FLOOR = 0.3;
export const HEAVY_EDIT = 0.6;
const ONE_PAGE = { firstEntryBullets: 3, otherEntryBullets: 2, projects: 2 };
const WORD = /[\p{L}\p{N}][\p{L}\p{N}+#.%$/-]*/gu;

const words = (text: string) => (text.toLowerCase().match(WORD) ?? []).map((w) => w.replace(/[.]+$/, ""));

/** Jaccard overlap of two texts' word sets, 0 to 1. */
export function similarity(a: string, b: string): number {
  const A = new Set(words(a)), B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

const sameCompany = (a: string, b: string) => { const x = a.toLowerCase().trim(), y = b.toLowerCase().trim(); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

/** Pair each tailored bullet with its likely original; greedy on the best remaining pair, so no original is claimed twice. */
export function alignBullets(tailored: string[], base: string[]): { pairs: (number | null)[]; scores: number[]; unused: number[] } {
  const cells: { i: number; j: number; s: number }[] = [];
  tailored.forEach((t, i) => base.forEach((b, j) => cells.push({ i, j, s: similarity(t, b) })));
  cells.sort((x, y) => y.s - x.s);
  const pairs: (number | null)[] = tailored.map(() => null), scores = tailored.map(() => 0), taken = new Set<number>();
  for (const { i, j, s } of cells) {
    if (s < MATCH_FLOOR) break;
    if (pairs[i] !== null || taken.has(j)) continue;
    pairs[i] = j; scores[i] = s; taken.add(j);
  }
  return { pairs, scores, unused: base.map((_, j) => j).filter((j) => !taken.has(j)) };
}

export interface BaseCv { summary: string | null; entries: { company: string; bullets: string[] }[] }
const plain = (s: string) => s.replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim();

/** The parts of cv.md the Studio compares against: the summary paragraph and each experience entry's bullets (base-cv.mjs). */
export function parseBaseCv(md: string): BaseCv {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const entries: BaseCv["entries"] = [];
  let inExp = false, current: BaseCv["entries"][number] | null = null;
  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+?)\s*$/);
    if (h2) { inExp = /experience|employment|work history/i.test(h2[1]); current = null; continue; }
    if (!inExp) continue;
    const h3 = line.match(/^###\s+(.+?)\s*$/);
    if (h3) { current = { company: plain(h3[1].split(/\s+[—–|]\s+|\s+-\s+/)[0]), bullets: [] }; entries.push(current); continue; }
    const b = line.match(/^\s*[-*+]\s+(.*)$/);
    if (b && current) current.bullets.push(plain(b[1]));
  }
  const start = lines.findIndex((l) => /^##\s+(professional\s+)?(summary|profile|about( me)?)\s*$/i.test(l.trim()));
  let summary: string | null = null;
  if (start >= 0) {
    const body: string[] = [];
    for (const l of lines.slice(start + 1)) { if (/^#{1,2}\s/.test(l)) break; if (l.trim()) body.push(l.trim()); else if (body.length) break; }
    summary = body.length ? plain(body.join(" ")) : null;
  }
  return { summary, entries };
}

export type Change = "same" | "edited" | "new";
export interface StudioBullet { id: string; tailored: string; base: string | null; change: Change; similarity: number }
export interface StudioItem { id: string; label: string; bullets: StudioBullet[]; restorable: string[] }
export interface StudioSection { id: "summary" | "experience" | "projects"; title: string; items: StudioItem[] }
export interface StudioDoc { sourceHash: string; sections: StudioSection[] }

export type BulletUse = { kind: "tailored" } | { kind: "base" } | { kind: "custom"; text: string };
export interface Preset { length: "full" | "one-page"; tone: "tailored" | "conservative" }
export interface StudioEdits { v: 1; sourceHash: string; preset: Preset; use: Record<string, BulletUse>; hidden: string[]; shown: string[]; restored: Record<string, number[]> }

/** FNV-1a over the saved payload text — binds edits to the CV they were made against. */
export function sourceHash(payloadText: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < payloadText.length; i++) { h ^= payloadText.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(36)}${payloadText.length.toString(36)}`;
}

export const emptyEdits = (hash: string): StudioEdits => ({ v: 1, sourceHash: hash, preset: { length: "full", tone: "tailored" }, use: {}, hidden: [], shown: [], restored: {} });

/** Saved edits, if they still belong to this payload; otherwise a clean slate. */
export const editsFor = (saved: StudioEdits | null | undefined, hash: string): StudioEdits => (saved && saved.v === 1 && saved.sourceHash === hash ? saved : emptyEdits(hash));

export function buildStudioDoc(payload: CvPayload, base: BaseCv, hash: string): StudioDoc {
  const bullet = (id: string, text: string, original: string | null, score: number): StudioBullet =>
    ({ id, tailored: text, base: original, change: original === null ? "new" : original.trim() === text.trim() ? "same" : "edited", similarity: original === null ? 0 : score });
  const sections: StudioSection[] = [];
  if (payload.summary?.trim()) sections.push({ id: "summary", title: payload.sections?.summary ?? "Professional Summary", items: [{ id: "s0", label: "Summary", restorable: [], bullets: [bullet("s0b0", payload.summary, base.summary, base.summary ? similarity(payload.summary, base.summary) : 0)] }] });
  if (payload.experience?.length) sections.push({ id: "experience", title: payload.sections?.experience ?? "Work Experience", items: payload.experience.map((e, k) => {
    const originals = base.entries.find((b) => sameCompany(b.company, e.company ?? ""))?.bullets ?? [];
    const tailored = (e.bullets ?? []).filter((b): b is string => typeof b === "string");
    const { pairs, scores, unused } = alignBullets(tailored, originals);
    return { id: `e${k}`, label: [e.role, e.company].filter(Boolean).join(" — "), bullets: tailored.map((t, n) => bullet(`e${k}b${n}`, t, pairs[n] === null ? null : originals[pairs[n]!], scores[n])), restorable: tailored.length ? unused.map((j) => originals[j]) : [] };
  }) });
  if (payload.projects?.length) sections.push({ id: "projects", title: payload.sections?.projects ?? "Projects", items: payload.projects.map((p, k) => ({
    id: `p${k}`, label: p.name ?? `Project ${k + 1}`, restorable: [], bullets: (p.bullets ?? []).filter((b): b is string => typeof b === "string").map((t, n) => bullet(`p${k}b${n}`, t, null, 0)),
  })) });
  return { sourceHash: hash, sections };
}

/** The ids a length preset hides — derived, so switching back restores exactly what the preset took (presetHidden). */
export function presetHidden(doc: StudioDoc, preset: Preset): Set<string> {
  const out = new Set<string>();
  if (preset.length !== "one-page") return out;
  for (const s of doc.sections) {
    if (s.id === "experience") s.items.forEach((item, k) => item.bullets.slice(k === 0 ? ONE_PAGE.firstEntryBullets : ONE_PAGE.otherEntryBullets).forEach((b) => out.add(b.id)));
    if (s.id === "projects") s.items.slice(ONE_PAGE.projects).forEach((i) => out.add(i.id));
  }
  return out;
}

export function hiddenSet(doc: StudioDoc, edits: StudioEdits): Set<string> {
  const out = presetHidden(doc, edits.preset);
  for (const id of edits.shown) out.delete(id);
  for (const id of edits.hidden) out.add(id);
  return out;
}

/** Which wording a bullet shows: an explicit choice wins; otherwise the conservative tone keeps heavily rewritten originals (bulletShown). */
export function bulletShown(b: StudioBullet, edits: StudioEdits): { source: "tailored" | "base" | "custom"; text: string } {
  const use = edits.use[b.id];
  if (use?.kind === "custom") return { source: "custom", text: use.text };
  const wantBase = use ? use.kind === "base" : edits.preset.tone === "conservative" && b.change === "edited" && b.similarity < HEAVY_EDIT;
  if (wantBase && b.base !== null) return { source: "base", text: b.base };
  return { source: "tailored", text: b.tailored };
}

/** The payload the PDF prints: the tailored payload with the member's choices applied. */
export function applyEdits(payload: CvPayload, doc: StudioDoc, edits: StudioEdits): CvPayload {
  const hidden = hiddenSet(doc, edits);
  const out: CvPayload = JSON.parse(JSON.stringify(payload));
  for (const s of doc.sections) {
    if (s.id === "summary") { const b = s.items[0].bullets[0]; out.summary = bulletShown(b, edits).text; continue; }
    const list = s.id === "experience" ? out.experience : out.projects;
    if (!list) continue;
    s.items.forEach((item, k) => {
      const restored = (edits.restored[item.id] ?? []).filter((i) => item.restorable[i] !== undefined).map((i) => item.restorable[i]);
      (list[k] as { bullets?: string[] }).bullets = [...item.bullets.filter((b) => !hidden.has(b.id)).map((b) => bulletShown(b, edits).text), ...restored];
    });
    if (s.id === "projects" && out.projects) out.projects = out.projects.filter((_, k) => !hidden.has(`p${k}`));
  }
  return out;
}


// ---- Keyword coverage (web cv-studio resolveView → coverage, coverage-meter): the report's extracted keywords, which of
// them the CV as it will print carries (lib/pipeline/keywords.ts keywordCount, career-ops' keyword-match), and which the
// member's edits removed that the tailored CV covered. ----

/** Every string the CV prints (contact links and codes aside) — what a keyword is looked for in. */
export function payloadText(payload: CvPayload): string {
  const skip = new Set(["lang", "page_format", "country", "url", "email", "phone", "linkedin", "github", "portfolio", "photo", "consent"]);
  const out: string[] = [];
  const walk = (v: unknown, key = "") => {
    if (skip.has(key)) return;
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach((x) => walk(x));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(payload);
  return out.join("\n");
}

export interface StudioCoverage { present: string[]; missing: string[]; pct: number | null; dropped: string[] }

export function studioCoverage(keywords: string[], payload: CvPayload, doc: StudioDoc, edits: StudioEdits): StudioCoverage {
  const has = (text: string) => (k: string) => keywordCount(k, text) > 0;
  const now = payloadText(applyEdits(payload, doc, edits));
  const tailored = payloadText(applyEdits(payload, doc, emptyEdits(edits.sourceHash)));
  const present = keywords.filter(has(now));
  const missing = keywords.filter((k) => !present.includes(k));
  const dropped = keywords.filter(has(tailored)).filter((k) => missing.includes(k));
  return { present, missing, pct: keywords.length ? Math.round((present.length / keywords.length) * 100) : null, dropped };
}

/** The job keywords a piece of text carries. */
export const keywordsIn = (keywords: string[], text: string): string[] => keywords.filter((k) => keywordCount(k, text) > 0);

/**
 * The bullet check of career-ops' rewrite gate (unsupportedClaims → bullet.invented): a figure in the rewrite that the
 * original and the current bullet do not carry is a metric moved in from elsewhere, so the rewrite is discarded.
 * (Upstream also runs verify-cv-facts.mjs against cv.md; that check does not run here.)
 */
export function unsupportedFigures(rewrite: string, source: string): string[] {
  const norm = (s: string) => s.toLowerCase().replace(/[,\s]/g, "");
  const have = norm(source);
  const figures = rewrite.match(/[$€£¥]?\d[\d,.]*\s?(?:%|x|k|m|bn|b|\+)?/gi) ?? [];
  return [...new Set(figures.map((f) => f.trim()).filter((f) => !have.includes(norm(f).replace(/[.]+$/, ""))))];
}

// Matching a posting's title against the member's archetypes — pure, no network, shared by the server (/api/capture,
// /api/discover through `titlePasses`) and the extension (the scan's posting branch). The archetypes arrive already
// read out of the member's own words by lib/search/expand.ts; this file only compares words.
//
// A phrase matches a title when every one of its words appears in the title as a whole word, in any order — so
// "ML Engineer" finds "Engineer, Machine Learning" and "AI" never finds "Maintenance". Exclusions always win.

export type ArchetypeFit = "primary" | "secondary" | "adjacent";
export const FITS: readonly ArchetypeFit[] = ["primary", "secondary", "adjacent"];
export const isFit = (v: unknown): v is ArchetypeFit => typeof v === "string" && (FITS as readonly string[]).includes(v);

/** One archetype as the matcher needs it — what the extension and the capture API carry. */
export interface SearchArchetype { name: string; fit: ArchetypeFit; titles: string[]; exclude: string[] }
export interface TitleMatch { matches: boolean; archetype?: string; fit?: ArchetypeFit }

export const ARCHETYPES_MAX = 12;
const NAME_MAX = 80, TITLES_MAX = 40, TITLE_MAX = 80;

/** Words that carry no meaning in a title: "Head of AI" and "Head, AI" are the same role. */
const STOPWORDS = new Set(["a", "an", "the", "of", "and", "or", "for", "to", "in", "on", "at", "with", "amp"]);

/** Abbreviations a title or a phrase may use for the same words — expanded on both sides, so either spelling finds the other. */
const ABBREVIATIONS: Record<string, string> = {
  sr: "senior", snr: "senior", jr: "junior", jnr: "junior",
  eng: "engineer", engr: "engineer", engg: "engineering",
  ml: "machine learning", ai: "artificial intelligence", nlp: "natural language processing", llm: "large language model", llms: "large language model", cv: "computer vision",
  pm: "product manager", tpm: "technical program manager", po: "product owner",
  swe: "software engineer", sde: "software development engineer", sdet: "software development engineer in test", sre: "site reliability engineer",
  vp: "vice president", svp: "senior vice president", evp: "executive vice president", avp: "assistant vice president",
  cto: "chief technology officer", ceo: "chief executive officer", coo: "chief operating officer", cfo: "chief financial officer", cpo: "chief product officer", cio: "chief information officer", ciso: "chief information security officer", cmo: "chief marketing officer", cdo: "chief data officer",
  mgr: "manager", mgmt: "management", dir: "director", exec: "executive", asst: "assistant", assoc: "associate", coord: "coordinator", spec: "specialist", rep: "representative", admin: "administrator",
  dev: "developer", devs: "developer", "front-end": "frontend", "back-end": "backend", "full-stack": "fullstack", fs: "fullstack",
  ux: "user experience", ui: "user interface", qa: "quality assurance", hr: "human resources", ops: "operations", "dev-ops": "devops", "ml-ops": "mlops", mlops: "mlops",
  bd: "business development", bdm: "business development manager", gtm: "go to market", "e-commerce": "ecommerce", sec: "security", infosec: "information security", it: "information technology", biz: "business", acct: "account", mktg: "marketing", fin: "finance",
};

const strip = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** One word to one form: engineers → engineer, technologies → technology. Same on both sides, so only consistency matters. */
function stem(w: string): string {
  if (w.length <= 3) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + "y";
  if (/(ss|us|is|os)$/.test(w)) return w;
  if (/s$/.test(w)) return w.slice(0, -1);
  return w;
}

/** A title or phrase as the words that matter: lower-case, no accents, abbreviations spelt out, stopwords gone, plurals folded. */
export function tokens(s: string): string[] {
  const out: string[] = [];
  const raw = strip(s).replace(/[^a-z0-9+#.\-]+/g, " ").split(/\s+/).filter(Boolean);
  const push = (w: string) => { w = w.replace(/^[.\-]+|[.\-]+$/g, ""); if (w && !STOPWORDS.has(w)) out.push(stem(w)); };
  for (let w of raw) {
    w = w.replace(/^[.\-]+|[.\-]+$/g, "");
    if (!w) continue;
    const full = ABBREVIATIONS[w];
    if (full) { full.split(" ").forEach(push); continue; }
    if (w.includes("-")) { for (const part of w.split("-")) { const f = ABBREVIATIONS[part]; if (f) f.split(" ").forEach(push); else push(part); } continue; }
    push(w);
  }
  return out;
}

/** Every word of `phrase` appears in `title`, as a whole word, in any order. A phrase with no words matches nothing. */
export function phraseIn(phrase: string, titleTokens: Set<string>): boolean {
  // career-ops' `word:` / `stem:` prefixes (title_filter): matching here is already word by word, so the prefix only goes.
  const ps = tokens(phrase.replace(/^\s*(word|stem):\s*/i, ""));
  return ps.length > 0 && ps.every((p) => titleTokens.has(p));
}

/**
 * Does this title pass, and against which archetype? Exclusions win — the member's global list and the archetype's own.
 * Archetypes are tried primary first, then secondary, then adjacent; the first whose name or any title the posting
 * carries labels it. The member's extra keywords match too, unlabelled. With nothing to match against, everything passes.
 */
export function matchTitle(title: string, include: string[], exclude: string[], archetypes: readonly SearchArchetype[] = []): TitleMatch {
  const t = new Set(tokens(title));
  const has = (phrase: string) => phraseIn(phrase, t);
  if (exclude.some(has)) return { matches: false };
  const keywords = include.filter((k) => tokens(k).length > 0);
  if (keywords.length === 0 && archetypes.length === 0) return { matches: true };
  for (const fit of FITS) {
    for (const a of archetypes) {
      if (a.fit !== fit || a.exclude.some(has)) continue;
      if (has(a.name) || a.titles.some(has)) return { matches: true, archetype: a.name, fit: a.fit };
    }
  }
  return { matches: keywords.some(has) };
}

const strs = (v: unknown, max: number, each: number): string[] => (Array.isArray(v) ? v.map((s) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, each) : "")).filter(Boolean).slice(0, max) : []);

/** Archetypes from a request body — anything not an archetype is dropped, never thrown. */
export function cleanArchetypes(v: unknown): SearchArchetype[] {
  if (!Array.isArray(v)) return [];
  const out: SearchArchetype[] = [];
  for (const x of v) {
    const a = x as Partial<SearchArchetype> | null;
    if (!a || typeof a !== "object" || typeof a.name !== "string") continue;
    const name = a.name.trim().replace(/\s+/g, " ").slice(0, NAME_MAX);
    if (!name) continue;
    out.push({ name, fit: isFit(a.fit) ? a.fit : "secondary", titles: strs(a.titles, TITLES_MAX, TITLE_MAX), exclude: strs(a.exclude, TITLES_MAX, TITLE_MAX) });
    if (out.length >= ARCHETYPES_MAX) break;
  }
  return out;
}

/** "AI Platform Lead · primary · Head of ML Platform, AI Infrastructure Lead, … · skips: Sales Engineer" — how the text was read, one line per archetype. */
export function previewLine(a: SearchArchetype, shown = 4): string {
  const titles = a.titles.filter((t) => t.toLowerCase() !== a.name.toLowerCase());
  const list = titles.length ? `${titles.slice(0, shown).join(", ")}${titles.length > shown ? ", …" : ""}` : "no other titles";
  return [a.name, a.fit, list, a.exclude.length ? `skips: ${a.exclude.slice(0, shown).join(", ")}${a.exclude.length > shown ? ", …" : ""}` : ""].filter(Boolean).join(" · ");
}
export const previewLines = (archetypes: readonly SearchArchetype[]) => archetypes.map((a) => previewLine(a));

/**
 * The archetype that already catches every title `keyword` catches — so the keyword adds nothing. True when one of the
 * archetype's phrases (its name or a title) has only words the keyword has too: any title holding the keyword's words
 * holds that phrase's. The archetype's own exclusions are not weighed, so this is a hint, never a rule.
 */
export function coveredBy(keyword: string, archetypes: readonly SearchArchetype[]): string | undefined {
  const k = new Set(tokens(keyword.replace(/^\s*(word|stem):\s*/i, "")));
  if (k.size === 0) return undefined;
  return archetypes.find((a) => [a.name, ...a.titles].some((p) => phraseIn(p, k)))?.name;
}

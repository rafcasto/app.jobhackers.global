// HTML → readable text, and the schema.org JobPosting a careers page embeds. Pure; no DOM.

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•", middot: "·" };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Strip to text: block tags become line breaks, list items get a dash, the rest goes. */
export function htmlToText(html: string): string {
  if (!html) return "";
  let s = html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<li\b[^>]*>/gi, "\n- ");
  s = s.replace(/<\/(p|div|section|article|li|ul|ol|h[1-6]|tr|table|blockquote|header|footer|main|aside|dd|dt)>/gi, "\n");
  s = s.replace(/<(h[1-6])\b[^>]*>/gi, "\n");
  s = s.replace(/<[^>]+>/g, " ");
  s = decodeEntities(s);
  return s.replace(/\r/g, "").replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** The part of a page that is the posting: <main>, else <article>, else the body without nav/header/footer/aside. */
export function pageBodyText(html: string): { title: string; text: string } {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim());
  let region = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ?? null;
  if (!region) {
    region = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
    region = region.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
  }
  return { title, text: htmlToText(region) };
}

/**
 * A rendered page, cut down to what the classifier reads, so a careers page's megabytes of script state, inline styles
 * and base64 images don't push it past /api/capture's size limit. Kept: JSON-LD blocks (jobPostingFromLd), every tag and
 * its `src`/`href` (boardFromPage, extractListing), the text. Dropped: comments, <style>/<svg>/<template>, inline script
 * bodies, `style=` attributes, data: URIs. Still too big after that: cut at a tag boundary, well under the limit, so the
 * JSON envelope and multi-byte text fit too.
 */
export function trimPageHtml(html: string, max: number): string {
  if (html.length <= max) return html;
  let s = html.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<(style|svg|template)\b[\s\S]*?<\/\1>/gi, "");
  // Script bodies go, except the two the server reads: JSON-LD, and SEEK's results data (lib/discover/seekSearches.ts).
  s = s.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs: string, body: string) => (/type\s*=\s*["']application\/ld\+json["']/i.test(attrs) || body.includes("window.SEEK_REDUX_DATA") ? m : `<script${attrs}></script>`));
  s = s.replace(/\s+style\s*=\s*("[^"]*"|'[^']*')/gi, "");
  s = s.replace(/=\s*(["'])data:[^"']*\1/gi, '=$1data:,$1');
  const cap = Math.floor(max * 0.85);
  if (s.length > cap) { const cut = s.lastIndexOf("<", cap); s = s.slice(0, cut > cap / 2 ? cut : cap); }
  return s;
}

export interface JobPostingLd { title: string; company: string; description: string; datePosted: string | null; validThrough: string | null; location: string }

/** The first schema.org JobPosting in the page's JSON-LD, if any (upstream lib/jd-page-fetch.mjs). */
export function jobPostingFromLd(html: string): JobPostingLd | null {
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const isJob = (o: unknown): o is Record<string, unknown> => !!o && typeof o === "object" && (String((o as Record<string, unknown>)["@type"] ?? "").toLowerCase() === "jobposting" || (Array.isArray((o as Record<string, unknown>)["@type"]) && ((o as Record<string, unknown>)["@type"] as string[]).some((t) => t.toLowerCase() === "jobposting")));
  const find = (v: unknown): Record<string, unknown> | null => {
    if (isJob(v)) return v;
    if (Array.isArray(v)) { for (const x of v) { const f = find(x); if (f) return f; } return null; }
    if (v && typeof v === "object" && Array.isArray((v as Record<string, unknown>)["@graph"])) return find((v as Record<string, unknown>)["@graph"]);
    return null;
  };
  for (const b of blocks) {
    let parsed: unknown;
    try { parsed = JSON.parse(decodeEntities(b.trim())); } catch { continue; }
    const job = find(parsed);
    if (!job) continue;
    const org = job.hiringOrganization as Record<string, unknown> | undefined;
    const locs = ([] as unknown[]).concat(job.jobLocation ?? []).map((l) => { const a = (l as Record<string, unknown>)?.address as Record<string, unknown> | undefined; return [a?.addressLocality, a?.addressRegion, a?.addressCountry].filter((x) => typeof x === "string").join(", "); }).filter(Boolean);
    // A date-only or date-time string keeps its own calendar day; converting through UTC could move it a day.
    const date = (v: unknown) => { const s = typeof v === "string" ? v.trim() : ""; const m = s.match(/^(\d{4}-\d{2}-\d{2})/); if (m) return m[1]; const d = new Date(s); return s && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null; };
    return { title: typeof job.title === "string" ? job.title.trim() : "", company: typeof org?.name === "string" ? org.name.trim() : "", description: htmlToText(typeof job.description === "string" ? job.description : ""), datePosted: date(job.datePosted), validThrough: date(job.validThrough), location: locs.join(" · ") };
  }
  return null;
}

/**
 * Where a <meta http-equiv="refresh"> sends the browser — a splash page's real address. Same host only; null otherwise.
 * careers.asbgroup.co.nz/asb/home is `content="0 URL=/"`.
 */
export function metaRefreshTarget(html: string, pageUrl: string): string | null {
  const m = html.slice(0, 20_000).match(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/i);
  if (!m) return null;
  const content = decodeEntities(m[0].match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1] ?? "");
  const target = content.match(/^\s*\d+\s*[;,]?\s*(?:url\s*=\s*)?["']?([^"']+?)["']?\s*$/i)?.[1];
  if (!target) return null;
  try {
    const base = new URL(pageUrl), to = new URL(target, base);
    if (!/^https?:$/.test(to.protocol) || to.host !== base.host || to.href === base.href) return null;
    to.hash = "";
    return to.href;
  } catch { return null; }
}

// Pure helpers behind /api/extension/inbox, /track-company and /me — and the popup, which imports `urlKey` to say
// "on your tracker" and `companyKey` to say "already tracked" before asking. No Firestore here; the routes do the reading and writing.

import type { CaptureVia, InboxItem } from "./contract";
import type { Application, StatusEvent } from "../pipeline/types";

/** Tracking noise that makes the same posting look like two. */
const NOISE_PARAMS = /^(utm_|gh_src$|gh_jid$|lever-source|source$|src$|ref$|referrer$|fbclid$|gclid$|mc_cid$|mc_eid$|trk$|trackingid$|refid$)/i;

/** One key per posting: lower-case host, no hash, no tracking params, no trailing slash. The same on both sides. */
export function urlKey(raw: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) if (NOISE_PARAMS.test(k)) u.searchParams.delete(k);
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.hostname}${path}${u.search}`.toLowerCase();
  } catch { return raw.trim().toLowerCase().replace(/\/+$/, ""); }
}

export const isIsoDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** A company's name from a careers host when the page gave none — careers.acme.com → Acme. */
export function companyFromHost(url: string): string {
  try {
    const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "");
    const parts = host.split(".").filter((p) => !/^(careers?|jobs?|apply|boards?|work|talent|recruit(ing|ment)?|hire|people|join|co|com|org|net|io|ai|nz|au|uk|us|eu|de|fr|es|ca|sg|in)$/.test(p));
    const core = parts[parts.length - 1] ?? host.split(".")[0];
    return core.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  } catch { return ""; }
}

/** The row an inbox item becomes — the shape Discover's "Inbox" writes, plus the text and verdict when we have them. */
export function applicationFromItem(item: InboxItem, today: string, now = Date.now(), via: CaptureVia = "extension"): Omit<Application, "id"> {
  const company = (item.company ?? "").trim() || companyFromHost(item.url);
  const location = (item.location ?? "").trim();
  const text = (item.text ?? "").trim();
  const jd = text ? [item.title && company ? `${item.title} — ${company}` : item.title, location ? `Location: ${location}` : "", "", text].filter((l, i) => i === 2 || l).join("\n").trim() : undefined;
  const row: Omit<Application, "id"> = {
    company, role: item.title.trim(), url: item.url, source: via === "share" ? "share sheet" : "extension", market: "visible", industry: "", score: null,
    state: "discovered", stateAt: today, discoveredAt: item.postedAt ?? today, appliedAt: null, discardReason: null,
    notes: location ? `Location: ${location}` : "",
    // career-ops' triage runs on every inbox row once it is written (lib/server/triage.ts); the row says so until then.
    triageStatus: "pending",
    createdAt: now, updatedAt: now,
  };
  if (jd) row.jd = jd;
  if (item.liveness) row.liveness = { ...item.liveness, checkedAt: new Date(now).toISOString() };
  return row;
}

export function eventForCapture(applicationId: string, url: string, today: string, now = Date.now(), via: CaptureVia = "extension"): Omit<StatusEvent, "id"> {
  let host = ""; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep "" */ }
  const by = via === "share" ? "from the share sheet" : "by the extension";
  return { applicationId, from: null, to: "discovered", at: today, source: "extension", note: host ? `Captured ${by} on ${host}` : `Captured ${by}`, createdAt: now };
}

// ---- Tracked companies: the profile list, one line per company, "Name — careers URL" ----
const SEP = /\s+[—–|]\s+|\s+-\s+/;
const URL_RE = /^(https?:\/\/\S+|[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?)$/i;

/** Hosts many companies share — a board there is "host/company", not "host". A company's own careers site is just its host. */
const SHARED_HOSTS = new Set(["boards.greenhouse.io", "job-boards.greenhouse.io", "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io", "jobs.lever.co", "jobs.eu.lever.co", "jobs.ashbyhq.com", "apply.workable.com", "jobs.smartrecruiters.com", "careers.smartrecruiters.com", "jobs.jobvite.com", "linkedin.com", "seek.co.nz", "seek.com.au", "wellfound.com", "indeed.com"]);
/** Path words that come before the company on a shared host — linkedin.com/company/initech, indeed.com/cmp/initech — kept in the key, never taken for the company. */
const COMPANY_PREFIX = /^(company|companies|cmp|jobs?|careers?|employers?|org|co|embed|job_board)$/i;

/**
 * One key per company: the host (lower-case, no www.) — except on hosts many companies share, where the company's
 * own path segment joins it. boards.greenhouse.io/acme/jobs/1 → boards.greenhouse.io/acme; linkedin.com/company/initech/jobs
 * → linkedin.com/company/initech; careers.acme.com/search → careers.acme.com. "" when the URL can't be read.
 */
export function companyKey(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (!SHARED_HOSTS.has(host)) return host;
    // Greenhouse's embed form names the board in a query: boards.greenhouse.io/embed/job_board?for=acme
    const embedded = u.searchParams.get("for");
    if (/greenhouse\.io$/.test(host) && u.pathname.split("/").includes("embed") && embedded) return `${host}/${embedded.toLowerCase()}`;
    const segs = u.pathname.split("/").filter(Boolean);
    let i = 0;
    while (i < segs.length && COMPANY_PREFIX.test(segs[i])) i++;
    const company = segs[i];
    if (!company) return host;
    return `${host}/${[...segs.slice(0, i), company].join("/")}`.toLowerCase();
  } catch { return ""; }
}

export function parseTracked(text: string | undefined): { name: string; url: string }[] {
  return (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const ps = l.split(SEP).map((s) => s.trim()).filter(Boolean);
    const url = ps.find((x) => URL_RE.test(x)) ?? "";
    return { name: ps.find((x) => x !== url) ?? "", url };
  });
}

/** Append "Name — url" unless a line already points at that company (see `companyKey`). Returns the new text and whether anything changed. */
export function appendTracked(text: string | undefined, name: string, url: string): { text: string; added: boolean; line: string } {
  const key = companyKey(url);
  const line = `${name.trim() || companyFromHost(url)} — ${url.trim()}`;
  const existing = parseTracked(text);
  if (key && existing.some((e) => companyKey(e.url) === key)) return { text: text ?? "", added: false, line };
  const base = (text ?? "").replace(/\s+$/, "");
  return { text: base ? `${base}\n${line}` : line, added: true, line };
}

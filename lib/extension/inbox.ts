// Pure helpers behind /api/extension/inbox, /track-company and /me — and the popup, which imports `urlKey` to say
// "on your tracker" before asking. No Firestore here; the routes do the reading and writing.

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
    company, role: item.title.trim(), url: item.url, source: via === "share" ? "share sheet" : "extension", industry: "", score: null,
    state: "discovered", stateAt: today, discoveredAt: item.postedAt ?? today, appliedAt: null, discardReason: null,
    notes: location ? `Location: ${location}` : "",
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

// ---- Tracked companies: the Compass list, one line per company, "Name — careers URL" ----
const SEP = /\s+[—–|]\s+|\s+-\s+/;
const URL_RE = /^(https?:\/\/\S+|[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?)$/i;
const hostOf = (u: string) => { try { return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

export function parseTracked(text: string | undefined): { name: string; url: string }[] {
  return (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const ps = l.split(SEP).map((s) => s.trim()).filter(Boolean);
    const url = ps.find((x) => URL_RE.test(x)) ?? "";
    return { name: ps.find((x) => x !== url) ?? "", url };
  });
}

/** Append "Name — url" unless a line already points at that host. Returns the new text and whether anything changed. */
export function appendTracked(text: string | undefined, name: string, url: string): { text: string; added: boolean; line: string } {
  const host = hostOf(url);
  const line = `${name.trim() || companyFromHost(url)} — ${url.trim()}`;
  const existing = parseTracked(text);
  if (host && existing.some((e) => hostOf(e.url) === host)) return { text: text ?? "", added: false, line };
  const base = (text ?? "").replace(/\s+$/, "");
  return { text: base ? `${base}\n${line}` : line, added: true, line };
}

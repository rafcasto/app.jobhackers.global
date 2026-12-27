// The landing page's way out to jobhackers.global: every button goes through /go/jobhackers?from=…, which counts the
// click and redirects.

export const JOBHACKERS_URL = "https://jobhackers.global/";
export const STORIES_PAGE_URL = "https://jobhackers.global/success-stories/";

export const OUTBOUND = {
  hero: "Top of the page",
  find: "How it works: Find",
  apply: "How it works: Apply",
  "follow-up": "How it works: Follow up",
  stories: "Below the member stories",
  closing: "Bottom of the page",
  "stories-link": "“Read every story” link",
} as const;
export type OutboundFrom = keyof typeof OUTBOUND;

export const isOutboundFrom = (v: unknown): v is OutboundFrom => typeof v === "string" && Object.hasOwn(OUTBOUND, v);
export const outboundHref = (from: OutboundFrom) => `/go/jobhackers?from=${from}`;
/** Fixed destinations only: the address never comes from the request, so this can't be used as an open redirect. */
export const outboundTarget = (from: OutboundFrom | null) => (from === "stories-link" ? STORIES_PAGE_URL : JOBHACKERS_URL);

/** Crawlers, link previews and prefetches follow links too; they aren't people leaving. */
export function isPersonClick(h: Headers): boolean {
  if (/prefetch|prerender/i.test(`${h.get("sec-purpose") ?? ""} ${h.get("purpose") ?? ""}`)) return false;
  const ua = h.get("user-agent") ?? "";
  return !!ua && !/bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|headless|lighthouse|curl|wget|python|axios|node-fetch|go-http/i.test(ua);
}

export interface OutboundClick { at: number; from: OutboundFrom; visitor: string }
export interface OutboundReport { clicks: number; visitors: number; bySource: { from: OutboundFrom; label: string; clicks: number; visitors: number }[]; truncated: boolean }

export function summarizeOutbound(clicks: OutboundClick[], truncated = false): OutboundReport {
  const bySource = (Object.keys(OUTBOUND) as OutboundFrom[]).map((from) => {
    const rows = clicks.filter((c) => c.from === from);
    return { from, label: OUTBOUND[from], clicks: rows.length, visitors: new Set(rows.map((c) => c.visitor)).size };
  }).filter((r) => r.clicks > 0).sort((a, b) => b.clicks - a.clicks);
  return { clicks: clicks.length, visitors: new Set(clicks.map((c) => c.visitor)).size, bySource, truncated };
}

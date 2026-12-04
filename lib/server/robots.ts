import { safeFetch, FetchRefused } from "./safeFetch";
import { robotsAllows, parseRobots, type RobotsGroup } from "../posting/robots";

// Before Discover reads a company's own page, it asks the site's robots.txt — career-ops' robots-check.mjs:
// RFC 9309, the group for our agent name or `*`, longest match wins, and it fails CLOSED when robots.txt
// can't be read (a 5xx, a timeout, a page that isn't a robots.txt): the member can always open the page
// by hand; we never read what a site asked crawlers not to. A 404 means no rules — allowed.

export const AGENT = "JobHackers";
const TTL_MS = 60 * 60 * 1000;
const cache = new Map<string, { groups: RobotsGroup[] | "none"; at: number }>();

export interface RobotsVerdict { allowed: boolean; reason: string }

export async function robotsVerdict(url: string): Promise<RobotsVerdict> {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`); } catch { return { allowed: false, reason: "not a URL" }; }
  const origin = u.origin;
  let entry = cache.get(origin);
  if (!entry || Date.now() - entry.at > TTL_MS) {
    try {
      const r = await safeFetch(`${origin}/robots.txt`, { timeoutMs: 6_000, maxBytes: 512 * 1024, accept: "text/plain,*/*;q=0.5" });
      if (r.status === 404 || r.status === 410) entry = { groups: "none", at: Date.now() };
      else if (r.status !== 200) return { allowed: false, reason: `robots.txt answered HTTP ${r.status}, so the site's rules couldn't be read` };
      else if (/^\s*<(!doctype|html)/i.test(r.text)) return { allowed: false, reason: "robots.txt came back as a web page, so the site's rules couldn't be read" };
      else entry = { groups: parseRobots(r.text), at: Date.now() };
    } catch (e) {
      return { allowed: false, reason: e instanceof FetchRefused ? e.message : "robots.txt couldn't be read" };
    }
    cache.set(origin, entry);
  }
  if (entry.groups === "none") return { allowed: true, reason: "no robots.txt" };
  const v = robotsAllows(entry.groups, AGENT, u.pathname + u.search);
  return v.allowed ? { allowed: true, reason: v.rule ? `allowed by ${v.rule}` : "no rule applies" } : { allowed: false, reason: `the site's robots.txt disallows automated reading (${v.rule})` };
}

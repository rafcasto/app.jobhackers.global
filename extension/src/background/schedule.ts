// The daily scan's arithmetic — when next, whether a missed one should run now, what the badge says — with no browser
// API in it, so it runs under test. index.ts owns the alarm, the badge and the trigger.

import type { MeResponse, ScanBoard } from "../../../lib/extension/contract";
import { companyFromHost, urlKey } from "../../../lib/extension/inbox";
import { originOf } from "./scan";

export interface ScheduleSettings { enabled: boolean; /** Local hour, 0–23. */ hour: number }
export const DEFAULT_SCHEDULE: ScheduleSettings = { enabled: false, hour: 7 };
export const SCHEDULE_ALARM = "scan.daily";
/** A scan older than this when the browser starts (or the alarm was missed) is worth redoing. */
export const STALE_MS = 20 * 60 * 60 * 1000;

export function normalizeHour(h: unknown): number { const n = typeof h === "number" ? h : Number(h); return Number.isInteger(n) && n >= 0 && n <= 23 ? n : DEFAULT_SCHEDULE.hour; }
export function normalizeSchedule(v: unknown): ScheduleSettings { const s = (v ?? {}) as Partial<ScheduleSettings>; return { enabled: s.enabled === true, hour: normalizeHour(s.hour) }; }

/** The next local `hour:00` strictly after `now`. */
export function nextRunAt(hour: number, now = new Date()): Date {
  const d = new Date(now); d.setHours(normalizeHour(hour), 0, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

/** On startup: the schedule is on and the last finished scan is older than STALE_MS (or there was none). */
export function shouldCatchUp(lastFinishedAt: string | null | undefined, enabled: boolean, now = new Date()): boolean {
  if (!enabled) return false;
  if (!lastFinishedAt) return true;
  const t = Date.parse(lastFinishedAt);
  return Number.isNaN(t) || now.getTime() - t > STALE_MS;
}

export const badgeText = (n: number): string => (n <= 0 ? "" : n > 99 ? "99+" : String(n));

/** The boards a scan reads: Portals › Tracked companies with a URL, then any unfolded Watchlist URL — deduped, named. The same list Explore and the popup use. */
export function boardsFromMe(me: Pick<MeResponse, "trackedCompanies" | "watchlist">): ScanBoard[] {
  const out: ScanBoard[] = me.trackedCompanies.map((c) => ({ name: c.name || companyFromHost(c.url), url: c.url }));
  for (const u of me.watchlist) out.push({ name: companyFromHost(u), url: u });
  const seen = new Set<string>();
  return out.filter((b) => originOf(b.url) && !seen.has(urlKey(b.url)) && seen.add(urlKey(b.url)));
}

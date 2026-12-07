import type { ScanSchedule } from "@/lib/pipeline/types";

// When a member's scheduled scan is due. The cron runs hourly; a member is due once their local day has reached the
// hour they chose and today's run hasn't happened — so a missed hour (a busy cron, a deploy) is picked up the next hour.

/** The member's local calendar day and hour, in their time zone (an unknown zone falls back to UTC). */
export function localNow(tz: string, now = new Date()): { date: string; hour: number } {
  let parts: Intl.DateTimeFormatPart[];
  try { parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now); }
  catch { parts = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now); }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) % 24 };
}

export function isDue(s: ScanSchedule | null | undefined, now = new Date()): boolean {
  if (!s?.enabled) return false;
  const hour = Number.isInteger(s.hour) ? Math.min(23, Math.max(0, s.hour)) : 7;
  const local = localNow(s.tz, now);
  return local.hour >= hour && s.lastRunDate !== local.date;
}

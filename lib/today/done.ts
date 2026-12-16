// Today's "Done": a row the member has dealt with for today. It hides until tomorrow; if it still needs them then,
// it comes back. Stored per member (users/{uid}/settings/todayDone) so it holds on every device. Only today's keys
// count — yesterday's list is ignored, never cleaned up by hand.

export interface TodayDoneDoc { day?: string; keys?: string[] }

/** The keys marked done today. */
export function doneToday(doc: TodayDoneDoc | null | undefined, today: string): Set<string> {
  return new Set(doc?.day === today ? doc.keys ?? [] : []);
}

/** The doc after marking `key` done today (yesterday's keys dropped). */
export function withDone(doc: TodayDoneDoc | null | undefined, today: string, key: string): Required<TodayDoneDoc> {
  const keys = doneToday(doc, today);
  keys.add(key);
  return { day: today, keys: [...keys] };
}

/** The doc after un-marking `keys` (all of today's when none are named). */
export function withoutDone(doc: TodayDoneDoc | null | undefined, today: string, keys?: readonly string[]): Required<TodayDoneDoc> {
  if (!keys) return { day: today, keys: [] };
  const left = [...doneToday(doc, today)].filter((k) => !keys.includes(k));
  return { day: today, keys: left };
}

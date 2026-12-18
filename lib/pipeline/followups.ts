import type { Application, CadenceSettings, Contact, StatusEvent, Touch } from "./types";
import type { ApplicationState } from "./stages";
import { addDays, daysBetween } from "./cadence";
import { onApplication } from "./contacts";

// career-ops' follow-up cadence (followup-cadence.mjs), one entry per application — what its web UI's
// Follow-ups page shows. computeUrgency and computeNextFollowupDate are ported line for line; the inputs map
// onto the app's data:
//   applications.md row           → the application (state, appliedAt)
//   data/follow-ups.md row        → an outbound touch with this applicationId (date, channel, contact, notes)
//   "- next #N date (set …)" pin  → application.followupPin
//   "- cleared #N date — note"    → application.followupRetired (a retire directive)
//   follow_ups.enabled            → cadence.enabled (false turns the follow-up features off)
//   "- redirect #N → #M"          → not needed: a row keeps its id for life, so follow-ups never change owner
//   contacts in the tracker notes → contacts linked to the application
// One deliberate difference: upstream measures Responded / Assessment / Interview from the application date,
// because its tracker keeps no per-state date. The app knows the day the state was reached (stateAt), and the
// cadence labels upstream shows ("answer a company response within…", "within this many days of reaching
// Interview") describe that day — so it is used.

export const ACTIONABLE_STATES = ["applied", "responded", "assessment", "interview"] as const satisfies readonly ApplicationState[];
type Actionable = (typeof ACTIONABLE_STATES)[number];
const isActionable = (s: ApplicationState): s is Actionable => (ACTIONABLE_STATES as readonly string[]).includes(s);

export type Urgency = "urgent" | "overdue" | "waiting" | "cold" | "retired";
export const URGENCY_LABEL: Record<Urgency, string> = { urgent: "URGENT", overdue: "OVERDUE", waiting: "waiting", cold: "COLD", retired: "retired" };
const URGENCY_ORDER: Record<Urgency, number> = { urgent: 0, overdue: 1, waiting: 2, cold: 3, retired: 9 };

export interface FollowupPin { date: string; setDate: string }
export interface FollowupRetired { setDate: string; note?: string }
export interface LoggedFollowup { id: string; date: string; channel: string; contact: string; notes: string }

export interface FollowupEntry {
  application: Application;
  status: Actionable;
  appliedDate: string;
  /** The day the current state was reached — the clock for Responded / Assessment / Interview. */
  reachedDate: string;
  daysSinceApplication: number;
  daysSinceLastFollowup: number | null;
  followupCount: number;
  /** Newest first. */
  followups: LoggedFollowup[];
  contacts: Contact[];
  urgency: Urgency;
  nextFollowupDate: string | null;
  /** Set when a pin is in force (it overrides the computed date). */
  nextOverride: string | null;
  daysUntilNext: number | null;
}

/** followup-cadence.mjs computeUrgency, verbatim in logic. `daysSinceStart` is days since applying (Applied) or since the state was reached. */
export function computeUrgency(cadence: CadenceSettings, status: Actionable, daysSinceStart: number, daysSinceLastFollowup: number | null, followupCount: number, hasRepliableContact = false): Urgency {
  const due: Urgency = hasRepliableContact ? "urgent" : "overdue";
  if (status === "applied") {
    if (followupCount >= cadence.applied_max_followups) return "cold";
    if (followupCount === 0 && daysSinceStart >= cadence.applied_first) return "overdue";
    if (followupCount > 0 && daysSinceLastFollowup !== null && daysSinceLastFollowup >= cadence.applied_subsequent) return "overdue";
    return "waiting";
  }
  if (status === "responded" || status === "assessment") {
    if (daysSinceLastFollowup !== null) return daysSinceLastFollowup >= cadence.responded_subsequent ? due : "waiting";
    if (daysSinceStart < cadence.responded_initial) return "urgent";
    if (daysSinceStart >= cadence.responded_subsequent) return due;
    return "waiting";
  }
  // interview
  if (cadence.interview_followups === false) return "waiting";
  if (daysSinceLastFollowup !== null) return daysSinceLastFollowup >= cadence.responded_subsequent ? due : "waiting";
  return daysSinceStart >= cadence.interview_thankyou ? due : "waiting";
}

/** followup-cadence.mjs computeNextFollowupDate, verbatim in logic. */
export function computeNextFollowupDate(cadence: CadenceSettings, status: Actionable, startDate: string, lastFollowupDate: string | null, followupCount: number): string | null {
  if (status === "applied") {
    if (followupCount >= cadence.applied_max_followups) return null; // cold
    if (followupCount === 0) return addDays(startDate, cadence.applied_first);
    if (lastFollowupDate) return addDays(lastFollowupDate, cadence.applied_subsequent);
    return addDays(startDate, cadence.applied_first);
  }
  if (status === "responded" || status === "assessment") {
    if (lastFollowupDate) return addDays(lastFollowupDate, cadence.responded_subsequent);
    return addDays(startDate, cadence.responded_initial);
  }
  if (cadence.interview_followups === false) return null;
  if (lastFollowupDate) return addDays(lastFollowupDate, cadence.responded_subsequent);
  return addDays(startDate, cadence.interview_thankyou);
}

/** followup-cadence.mjs isRetired: a retirement holds until a follow-up is logged AFTER the day it was made (same-day ties keep it —
 *  "log a final follow-up, then retire"). It closes the follow-up loop only, never the application. */
export function isRetired(retired: FollowupRetired | null | undefined, lastFollowupDate: string | null): boolean {
  if (!retired) return false;
  if (lastFollowupDate && lastFollowupDate > retired.setDate) return false;
  return true;
}

/** A pin applies until a follow-up is logged AFTER the day it was set; ties favour the pin (resolveNextOverride). */
export function resolveNextOverride(pin: FollowupPin | null | undefined, lastFollowupDate: string | null): string | null {
  if (!pin) return null;
  if (lastFollowupDate && lastFollowupDate > pin.setDate) return null;
  return pin.date;
}

/** When the member applied: appliedAt, else the first move to Applied in the ledger, else the day the row reached its state. */
export function appliedDateOf(app: Application, events: StatusEvent[]): string {
  if (app.appliedAt) return app.appliedAt;
  const first = events.filter((e) => e.applicationId === app.id && e.to === "applied").map((e) => e.at).sort()[0];
  return first ?? app.stateAt;
}

const repliable = (c: Contact) => (c.email ? !/no-?reply|donotreply/i.test(c.email) : !!c.name?.trim());

/** followup-cadence.mjs analyzeFromContent, over the app's collections: one entry per actionable application, by pressure.
 *  Retired entries sort last; `splitRetired` separates them (upstream counts them but does not list them).
 *  `cadence.enabled === false` turns follow-ups off: no entries at all. */
export function followupEntries(applications: Application[], touches: Touch[], contacts: Contact[], events: StatusEvent[], cadence: CadenceSettings, today: string): FollowupEntry[] {
  const out: FollowupEntry[] = [];
  if (cadence.enabled === false) return out;
  for (const app of applications) {
    if (!isActionable(app.state)) continue;
    if (app.state === "interview" && cadence.interview_followups === false) continue;
    const appliedDate = appliedDateOf(app, events);
    const reachedDate = app.state === "applied" ? appliedDate : app.stateAt || appliedDate;
    const followups: LoggedFollowup[] = touches
      .filter((t) => t.applicationId === app.id && t.direction === "out" && t.at >= appliedDate)
      .map((t) => ({ id: t.id, date: t.at, channel: t.channel ?? (t.kind === "thankyou" ? "Email" : "Other"), contact: t.contactName ?? contacts.find((c) => c.id === t.contactId)?.name ?? "", notes: t.body ?? "" }))
      .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
    const lastFollowupDate = followups[0]?.date ?? null;
    const daysSinceLastFollowup = lastFollowupDate ? daysBetween(lastFollowupDate, today) : null;
    const mine = contacts.filter((c) => onApplication(c, app.id));
    let urgency = computeUrgency(cadence, app.state, daysBetween(reachedDate, today), daysSinceLastFollowup, followups.length, mine.some(repliable));
    let nextFollowupDate = computeNextFollowupDate(cadence, app.state, reachedDate, lastFollowupDate, followups.length);
    // A pinned next date wins over the computed cadence (it even revives a cold application) until a follow-up logged after it.
    const nextOverride = resolveNextOverride(app.followupPin, lastFollowupDate);
    if (nextOverride) { nextFollowupDate = nextOverride; urgency = daysBetween(nextOverride, today) >= 0 ? "overdue" : "waiting"; }
    // A retirement outranks a pin: it means "there is no channel here", which no computed or pinned date can make true.
    if (isRetired(app.followupRetired, lastFollowupDate)) { urgency = "retired"; nextFollowupDate = null; }
    out.push({
      application: app, status: app.state, appliedDate, reachedDate,
      daysSinceApplication: daysBetween(appliedDate, today), daysSinceLastFollowup, followupCount: followups.length, followups, contacts: mine,
      urgency, nextFollowupDate, nextOverride, daysUntilNext: nextFollowupDate ? daysBetween(today, nextFollowupDate) : null,
    });
  }
  return out.sort((a, b) => URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency]
    || (a.daysUntilNext ?? Infinity) - (b.daysUntilNext ?? Infinity)
    || b.daysSinceApplication - a.daysSinceApplication
    || a.application.company.localeCompare(b.application.company));
}

/** Active entries (listed) and retired ones (counted, revivable). */
export function splitRetired(entries: FollowupEntry[]): { active: FollowupEntry[]; retired: FollowupEntry[] } {
  return { active: entries.filter((e) => e.urgency !== "retired"), retired: entries.filter((e) => e.urgency === "retired") };
}

/** Due now: urgent or overdue — upstream's "actionable" count. */
export const isDue = (e: FollowupEntry) => e.urgency === "urgent" || e.urgency === "overdue";

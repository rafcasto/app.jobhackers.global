import type { Application, CadenceSettings, Contact, Touch } from "./types";
import { stageOf } from "./stages";
import { contactAppIds } from "./contacts";

// Follow-up alarms are derived, never stored (docs/UX_RECOMMENDATION.md §4.2):
//   due = last outbound touch + interval(stage, how many follow-ups so far)
// with career-ops' defaults (followup-cadence.mjs DEFAULT_CADENCE). A member changes
// the cadence in Settings and every due date recomputes.

export const DEFAULT_CADENCE: CadenceSettings = {
  applied_first: 7,
  applied_subsequent: 7,
  applied_max_followups: 2,
  responded_initial: 1,
  responded_subsequent: 3,
  interview_thankyou: 1,
  interview_followups: true,
};

export const todayISO = (d = new Date()): string => {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00`), b = new Date(`${to}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

export type ThreadStatus = "due" | "waiting" | "replied" | "quiet" | "none";

export interface Thread {
  contact: Contact;
  application: Application | null;
  touches: Touch[];
  lastOut: Touch | null;
  lastIn: Touch | null;
  /** Outbound messages since the last reply. */
  unansweredOut: number;
  /** Follow-ups (not the first outreach) since the last reply. */
  followups: number;
  silentDays: number | null;
  dueOn: string | null;
  status: ThreadStatus;
  /** The next outbound's kind, when one is due or waiting. */
  nextKind: Touch["kind"] | null;
  /** "follow-up 1 of 2" */
  position: string | null;
}

/** All of a contact's touches, the derived alarm, and which list it belongs on. */
export function threadFor(contact: Contact, touches: Touch[], application: Application | null, cadence: CadenceSettings, today = todayISO()): Thread {
  const mine = touches.filter((t) => t.contactId === contact.id).sort((a, b) => a.at.localeCompare(b.at));
  const lastIn = [...mine].reverse().find((t) => t.direction === "in") ?? null;
  const lastOut = [...mine].reverse().find((t) => t.direction === "out") ?? null;
  const sinceReply = lastIn ? mine.filter((t) => t.at > lastIn.at || (t.at === lastIn.at && t.direction === "out" && t.createdAt! > (lastIn.createdAt ?? 0))) : mine;
  const unansweredOut = sinceReply.filter((t) => t.direction === "out").length;
  const followups = Math.max(0, unansweredOut - (lastIn ? 0 : 1));

  const base: Omit<Thread, "silentDays" | "dueOn" | "status" | "nextKind" | "position"> = { contact, application, touches: mine, lastOut, lastIn, unansweredOut, followups };

  if (mine.length === 0) return { ...base, silentDays: null, dueOn: null, status: "none", nextKind: "outreach", position: null };

  // A reply is the latest thing: the member owes an answer. It is "replied" until they write back.
  if (lastIn && (!lastOut || lastIn.at > lastOut.at || (lastIn.at === lastOut.at && (lastIn.createdAt ?? 0) > (lastOut.createdAt ?? 0)))) {
    return { ...base, silentDays: null, dueOn: null, status: "replied", nextKind: "followup", position: null };
  }

  const stage = application ? stageOf(application.state) : "applied";
  const silentDays = lastOut ? daysBetween(lastOut.at, today) : null;
  let interval: number | null;
  let max: number;
  let nextKind: Touch["kind"] = "followup";
  switch (stage) {
    case "responded":
      interval = followups === 0 ? cadence.responded_initial : cadence.responded_subsequent; max = Infinity; break;
    case "interview":
      interval = cadence.interview_thankyou; max = 1; nextKind = "thankyou"; break;
    case "offer": case "hired":
      interval = null; max = 0; break;
    default:
      interval = followups === 0 ? cadence.applied_first : cadence.applied_subsequent; max = cadence.applied_max_followups;
  }
  if (application && (application.state === "rejected" || application.state === "discarded" || application.state === "skip")) { interval = null; max = 0; }

  if (interval === null || followups >= max) {
    return { ...base, silentDays, dueOn: null, status: "quiet", nextKind: null, position: max > 0 && Number.isFinite(max) ? `${followups} of ${max} sent` : null };
  }
  const dueOn = addDays(lastOut!.at, interval);
  const position = Number.isFinite(max) ? `follow-up ${followups + 1} of ${max}` : `follow-up ${followups + 1}`;
  return { ...base, silentDays, dueOn, status: dueOn <= today ? "due" : "waiting", nextKind, position };
}

export function threadsFor(contacts: Contact[], touches: Touch[], applications: Application[], cadence: CadenceSettings, today = todayISO()): Thread[] {
  const byId = new Map(applications.map((a) => [a.id, a]));
  // A contact on several roles: the thread follows the first one still on the pipeline (each application page shows its own mail).
  return contacts.map((c) => { const ids = contactAppIds(c); return threadFor(c, touches, ids.map((id) => byId.get(id)).find(Boolean) ?? null, cadence, today); });
}

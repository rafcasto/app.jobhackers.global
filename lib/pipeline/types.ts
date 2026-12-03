import type { ApplicationState, ContactType, RejectPattern, ReplyType } from "./stages";

// Everything the Pipeline stores, under users/{uid}. Dates are ISO `YYYY-MM-DD` strings
// (the member's calendar day, as career-ops' ledger keeps them); timestamps are ms.

export interface Profile {
  email: string;
  firstName?: string;
  lastName?: string;
  country?: string;
  createdAt?: number;
}

/** One row of the tracker — a posting the member found, whatever happened to it since. */
export interface Application {
  id: string;
  company: string;
  role: string;
  url?: string;
  /** Where it came from — a board, a referral, a scan. */
  source?: string;
  industry?: string;
  /** career-ops global score, 1–5 with one decimal. Absent until evaluated. */
  score?: number | null;
  state: ApplicationState;
  /** The day the current state was set. */
  stateAt: string;
  discoveredAt: string;
  appliedAt?: string | null;
  /** Why it was rejected / discarded — the Defects vocabulary. */
  rejectPattern?: RejectPattern | null;
  notes?: string;
  /** The posting's text as pasted — archived verbatim, as career-ops does. */
  jd?: string;
  /** The in-app evaluation report (Markdown, ends with a Machine Summary). */
  report?: string;
  /** What the report's Machine Summary said. */
  summary?: { archetype: string; seniority: string; remote: string; risk_level: string; final_decision: string; hard_stop: boolean } | null;
  /** The tailored CV for this posting (Markdown), when one has been drafted. */
  tailoredCv?: string;
  createdAt?: number;
  updatedAt?: number;
}

/** The append-only ledger: one line per real status change (career-ops status-log.tsv). */
export interface StatusEvent {
  id: string;
  applicationId: string;
  from: ApplicationState | null;
  to: ApplicationState;
  at: string;
  source: "web" | "coach" | "reply" | "correction";
  note?: string;
  createdAt?: number;
}

/** The phonebook (career-ops data/contacts.tsv). */
export interface Contact {
  id: string;
  name: string;
  company: string;
  type: ContactType;
  title?: string;
  linkedin?: string;
  email?: string;
  applicationId?: string | null;
  notes?: string;
  createdAt?: number;
}

/** One message in either direction. The cadence derives every alarm from these. */
export interface Touch {
  id: string;
  contactId: string;
  applicationId?: string | null;
  direction: "out" | "in";
  kind: "outreach" | "followup" | "thankyou" | "reply";
  at: string;
  body?: string;
  /** For an inbound touch: how reply-watch classified it. */
  replyType?: ReplyType | null;
  /** Once the member accepted the suggested tracker change. */
  accepted?: boolean;
  createdAt?: number;
}

export interface CadenceSettings {
  applied_first: number;
  applied_subsequent: number;
  applied_max_followups: number;
  responded_initial: number;
  responded_subsequent: number;
  interview_thankyou: number;
}

/** Field values of one Compass / Artefacts section — plain strings, one per field. */
export type SectionValues = Record<string, string>;
export type Workbook = Record<string, SectionValues>;

export type CoachRole = "user" | "assistant";
export interface CoachMessage { role: CoachRole; content: string }

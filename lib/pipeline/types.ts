import type { OutcomeEntry } from "./calibrate";
import type { StudioEdits } from "./cvStudio";
import type { TouchMail } from "../mail/types";
import type { PeopleResearch } from "./peopleResearch";
import type { ApplicationState, ContactType, DiscardReason, ReplyType, TriageVerdict } from "./stages";

// Everything the Pipeline stores, under users/{uid}. Dates are ISO `YYYY-MM-DD` strings
// (the member's calendar day, as career-ops' ledger keeps them); timestamps are ms.

export interface Profile {
  email: string;
  firstName?: string;
  lastName?: string;
  country?: string;
  createdAt?: number;
  /** Triage after a scan: "auto" (career-ops' CLI pipeline — every new role is scored) or "manual" (career-ops' web —
   *  new roles wait unscored until you pick some and press Triage). Default auto. */
  triageMode?: "auto" | "manual";
  /** The scheduled scan (career-ops' web Scheduled scans), run on the server once a day at this local hour. */
  scanSchedule?: ScanSchedule | null;
  /** The day each career-ops primary source last changed (cv.md, article-digest.md, config/profile.yml, modes/_profile.md),
   *  recorded on save — reeval-candidates.mjs reads it from git or the file's mtime (lib/pipeline/sourceChanges.ts). */
  sourcesChangedAt?: Record<string, string> | null;
}

export interface ScanSchedule {
  enabled: boolean;
  /** 0–23, in `tz`. */
  hour: number;
  /** IANA time zone, from the browser when saved. */
  tz: string;
  /** Written by the server after a run. */
  lastRunDate?: string | null;
  lastRunAt?: string | null;
  lastResult?: string | null;
}

/** One row of the tracker — a posting the member found, whatever happened to it since. */
export interface Application {
  id: string;
  company: string;
  role: string;
  url?: string;
  /** Where it came from — a board, a referral, a scan. */
  source?: string;
  /** Visible (job boards, portals, scans) or hidden (referrals, intros, contacts, pitches) market — the member's choice.
   *  Set when the row is made (from a posting: visible; by hand: hidden) and changed from the row. Absent on older rows:
   *  lib/pipeline/market.ts marketOf() reads a default. */
  market?: "visible" | "hidden" | null;
  industry?: string;
  /** career-ops' report number (the tracker `#`), handed out the first time the row gets a report (lib/pipeline/reportNum.ts). */
  reportNum?: number | null;
  /** career-ops global score, 1–5 with one decimal. Absent until evaluated. */
  score?: number | null;
  state: ApplicationState;
  /** The day the current state was set. */
  stateAt: string;
  discoveredAt: string;
  appliedAt?: string | null;
  /** Why it left the funnel — career-ops' discard-reasons vocabulary. */
  discardReason?: DiscardReason | null;
  /** A pinned next follow-up date (career-ops' "- next #N date (set …)"): wins over the cadence until a later follow-up is logged. */
  followupPin?: { date: string; setDate: string } | null;
  /** A retire directive (career-ops' "- cleared #N date — note"): out of the cadence until a later follow-up is logged. Not a status change. */
  followupRetired?: { setDate: string; note?: string } | null;
  /** The New application kit's outreach drafts (career-ops' web kit: recruiter note, hiring-manager message, referral, emails). */
  outreach?: Record<string, string> | null;
  /** Outreach › LinkedIn note: the unsent draft to each contact on this role, by contact id. Cleared once marked sent (the touch keeps the text). */
  linkedinNotes?: Record<string, string> | null;
  /** The CV Studio's edits on the tailored CV (lib/pipeline/cvStudio.ts), bound to the cvPayload they were made against. */
  cvStudioEdits?: StudioEdits | null;
  /** Career tools run on this row (ideas · hm-audit · ats), each answer with the day it was run. */
  toolOutputs?: Record<string, { text: string; at: string }> | null;
  /** Evaluation options: "focused" when the member picked sections (career-ops' evaluation-options), with the ids. */
  evaluationScope?: "full" | "focused" | null;
  evaluationSections?: string[] | null;
  /** career-ops' outcome journal (outcome.md): append-only, the last entry is the truth. */
  outcomes?: OutcomeEntry[];
  notes?: string;
  /** The posting's text as pasted — archived verbatim, as career-ops does. */
  jd?: string;
  /** The in-app evaluation report (Markdown, ends with a Machine Summary). */
  report?: string;
  /** What the report's Machine Summary said (career-ops' schema, the keys the row shows). */
  summary?: {
    archetype: string; seniority: string; remote: string; risk_level: string; final_decision: string; hard_stop: boolean;
    legitimacy_tier?: string; work_auth?: string; confidence?: string; positioning_band?: string; via?: string | null; advertised_comp?: string | null; next_action?: string;
  } | null;
  /** career-ops' triage (triage): the one TRIAGE line, read. Written by the server when the row enters the inbox. */
  triage?: Triage | null;
  /** The latest server evaluation of this row (lib/server/evaluate.ts) — for the "Evaluating…" badge and to pick the run up again. */
  evaluationRun?: import("./evaluationRunState").RowEvaluationRun | null;
  /** Each draft's saved versions, newest first (lib/pipeline/draftRunState.ts). The draft's own field below is the version in use. */
  draftVersions?: Partial<Record<string, import("./draftRunState").DraftVersion[]>> | null;
  /** The slow drafts' server runs (research · tailoredCv · coverLetter), by draft — for the sheet and the bell. */
  draftRuns?: Partial<Record<string, import("./draftRunState").RowDraftRun>> | null;
  /** When Triage's Evaluate handed this row to the server (app/api/evaluate, `background`): it reads as "Evaluating…" until the run itself starts. */
  evaluationQueuedAt?: number | null;
  triageStatus?: "pending" | "done" | "error" | null;
  triageError?: string | null;
  /** The tailored CV for this posting (Markdown), when one has been drafted. */
  tailoredCv?: string;
  /** career-ops' CV PDF: the render payload (modes/pdf.md's JSON Input Schema, as JSON text) the `pdf` mode emitted, so the same PDF downloads again without a model run. */
  cvPayload?: string;
  cvPdfFormat?: "a4" | "letter";
  /** The mode's notes: requirements left unclaimed, wording to check. */
  cvPdfNotes?: string;
  /** The day the PDF was last downloaded. */
  cvPdfAt?: string;
  /** Ask-first cv.md entries (`<!-- visibility: ask -->`) the member agreed to use for this application: career-ops' `--allow-ask=<id>`. */
  factAllowAsk?: string[] | null;
  /** career-ops' latex / latex-tex: the last tailored .tex built for this posting (the member compiles it). */
  cvTex?: string;
  /** The application kit — each a Markdown draft saved on the row (career-ops' cover · apply answers · email modes). */
  coverLetter?: string;
  answers?: string;
  email?: string;
  /** People research (career-ops' contacto, Steps 1–3): who the last search confirmed for this role. */
  people?: PeopleResearch | null;
  /** Company research (career-ops' deep), saved once. */
  research?: string;
  /** The interview suite (interview-prep · interview/practice · interview/debrief · interview-redflag) and the offer stage (offer-prep · salary-gap). */
  interviewPrep?: string;
  /** career-ops' assessment-log.mjs: skills assessments and take-homes, one row per event (lib/pipeline/assessments.ts). */
  assessments?: AssessmentRow[];
  /** career-ops' interview/plan: the time-blocked prep plan to the interview, with its calendar JSON (plan-ics.mjs). */
  interviewPlan?: string;
  practice?: string;
  debrief?: string;
  redFlags?: string;
  offerPrep?: string;
  salaryGap?: string;
  /** career-ops' Role Change Radar: the baseline description, later captures and their comparisons (lib/server/roleRadar.ts). Written by the server. */
  roleRadar?: import("./roleRadarTypes").RadarState | null;
  /** What the posting page said when it was fetched: still open, closed, or unreadable. */
  liveness?: { result: "active" | "closed" | "uncertain"; code: string; evidence: string; checkedAt: string } | null;
  createdAt?: number;
  updatedAt?: number;
}

/** One assessment-log.mjs row (data/assessments.tsv's columns, parsed): a skills test or a take-home. */
export interface AssessmentRow {
  date: string; company: string; reportNum: string | null; platform: string; subject: string;
  threshold: number | null; score: number | null; staleNote: string | null;
  kind: "skills-test" | "take-home"; deadline: string | null; deliverable: string | null; requirementsUrl: string | null; submittedAt: string | null; proof: string | null;
}

/** The first-pass verdict on an inbox row — modes/triage.md's one line. The row stays Discovered whatever it says. */
export interface Triage {
  verdict: TriageVerdict;
  /** 0–5, one decimal; 0 for an inaccessible posting. */
  score: number | null;
  reason: string;
  /** The line as written, for the record. */
  line: string;
  /** ISO timestamp. */
  at: string;
  company?: string;
  role?: string;
  model?: string;
  /** Set when the Priority Override List forced the PASS. */
  override?: "priority";
}

/** The append-only ledger: one line per real status change (career-ops status-log.tsv). */
export interface StatusEvent {
  id: string;
  applicationId: string;
  from: ApplicationState | null;
  to: ApplicationState;
  at: string;
  /** `coach` is the name older ledger rows carry for what is now `mode`. */
  source: "web" | "mode" | "coach" | "reply" | "correction" | "extension";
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
  /** The first application linked — kept for older readers. `applicationIds` is the full list (lib/pipeline/contacts.ts). */
  applicationId?: string | null;
  /** Every application this person is on: a recruiter can handle more than one role. */
  applicationIds?: string[];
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
  /** A follow-up logged by hand (career-ops' data/follow-ups.md row): the channel and who it went to. contactId is "" when the person isn't a saved contact. */
  channel?: "Email" | "LinkedIn" | "Phone" | "Other";
  contactName?: string;
  /** Sent from, or picked up in, a linked mailbox (lib/mail/types.ts). A picked-up reply arrives with replyType null — unclassified. */
  mail?: TouchMail | null;
  /** The other side's email domain (acme.com) — every picked-up or sent email carries it, so mail groups by company. */
  domain?: string | null;
  /** Why the email landed on this application (lib/mail/attribute.ts), or "manual" when the member moved it. */
  matchReason?: "thread" | "only" | "named" | "domain" | "name-domain" | "ats" | "sender-name" | "sent" | "manual" | null;
  /** The contact is on several applications and the email names none of them — the member picks one. */
  needsApplication?: boolean;
  /** Files sent with it (names only). */
  attachments?: string[];
  createdAt?: number;
}

export interface CadenceSettings {
  /** career-ops' follow_ups.enabled: false turns the follow-up features off. Default true. */
  enabled?: boolean;
  applied_first: number;
  applied_subsequent: number;
  applied_max_followups: number;
  responded_initial: number;
  responded_subsequent: number;
  interview_thankyou: number;
  /** career-ops' interview_followups: false leaves Interview rows out of the cadence. Default true. */
  interview_followups?: boolean;
}

/** Field values of one profile / CV / story bank section — plain strings, one per field. */
export type SectionValues = Record<string, string>;
export type Workbook = Record<string, SectionValues>;

import type { LibraryEntry, LibraryKind } from "../../lib/apply/library";
import type { MailSuggestion, MailboxSettings } from "../../lib/mail/types";
import type { Application, Contact, StatusEvent, Touch } from "../../lib/pipeline/types";

// An invented member's search, as it stands on one fixed day. No real person, and no company meant.
export const TODAY = "2026-03-16";
const at = Date.parse(`${TODAY}T09:00:00Z`), H = 3_600_000;
const app = (a: Partial<Application> & Pick<Application, "id" | "company" | "role" | "state">): Application => ({ stateAt: "2026-03-10", discoveredAt: "2026-03-01", source: "LinkedIn", market: "visible", url: "https://example.com/job", createdAt: at, ...a });

export const RESEARCH = "## What they do\n\nNorthwind runs payments for small shops in twelve countries.\n\n## Why now\n\nThey opened a Berlin office in January and are hiring its first product team.";
export const CV = "# Alex Rivera\n\n## Summary\nProduct manager, payments and B2B software.\n\n## Experience\n### Harbor Pay | Senior Product Manager | 2021 to now\n- Launched payments in three markets\n- Cut onboarding from nine days to two\n- Ran the weekly product review\n\n## Education\n- BSc Economics\n\n## Skills\nRoadmaps, SQL";
export const LETTER = "Dear Maya,\n\nYour Berlin team is about to do what I did at Harbor Pay: open a new market with a small product team.\n\nI would like to talk about how.\n\nAlex Rivera";
export const JD = "Senior Product Manager\n\nRequirements\n- Experience with SQL\n- Experience with Kubernetes\n- Roadmaps\n\nYou will open the Berlin market.";
export const REPORT = "## Fit\n\nStrong match.\n\n## Keywords\n\npayments, onboarding, SQL, roadmaps, Kubernetes";
export const PAYLOAD = JSON.stringify({ candidate: { name: "Alex Rivera", email: "alex@example.com" }, summary: "Product manager, payments and B2B software.", skills: [{ category: "Tools", items: ["SQL", "Roadmaps"] }],
  experience: [{ company: "Harbor Pay", role: "Senior Product Manager", dates: "2021 - now", bullets: ["Opened three markets for payments", "Cut onboarding from nine days to two", "Set the roadmap for a team of six"] }] });

export const applications: Application[] = [
  app({ id: "northwind", company: "Northwind Labs", role: "Senior Product Manager", state: "evaluated", score: 4.6, research: RESEARCH, report: REPORT, jd: JD }),
  app({ id: "fable", company: "Fable & Co", role: "Product Lead", state: "evaluated", score: 4.2, research: RESEARCH, market: "hidden", source: "Referral" }),
  app({ id: "lumen", company: "Lumen Health", role: "Product Manager", state: "applied", score: 4.4, stateAt: "2026-03-02", appliedAt: "2026-03-02" }),
  app({ id: "orchard", company: "Orchard Bank", role: "Group Product Manager", state: "applied", score: 4.1, stateAt: "2026-03-12", appliedAt: "2026-03-12", market: "hidden", source: "Contact" }),
  app({ id: "tidal", company: "Tidal Works", role: "Senior Product Manager", state: "responded", score: 4.3, stateAt: "2026-03-13", appliedAt: "2026-02-26" }),
  app({ id: "juniper", company: "Juniper Mobility", role: "Head of Product", state: "interview", score: 4.7, stateAt: "2026-03-11", appliedAt: "2026-02-18", market: "hidden", source: "Referral" }),
  app({ id: "cobalt", company: "Cobalt Studio", role: "Product Manager", state: "offer", score: 4.5, stateAt: "2026-03-14", appliedAt: "2026-02-10" }),
  app({ id: "marble", company: "Marble Insurance", role: "Product Owner", state: "rejected", score: 3.6, stateAt: "2026-03-05", appliedAt: "2026-02-12" }),
  app({ id: "quarry", company: "Quarry Data", role: "Product Manager", state: "skip", score: 2.8, stateAt: "2026-03-04" }),
  app({ id: "sable", company: "Sable Retail", role: "Senior Product Manager", state: "applied", score: 3.9, stateAt: "2026-02-10", appliedAt: "2026-02-10", followupRetired: { setDate: "2026-03-08", note: "Hiring paused" } }),
];
export const inbox: Application[] = [app({ id: "willow", company: "Willow Energy", role: "Product Manager", state: "discovered", triage: { verdict: "PASS", score: 4, reason: "Close to your last role.", line: "PASS 4.0", at: `${TODAY}T08:00:00Z` }, triageStatus: "done" })];

export const contacts: Contact[] = [
  { id: "maya", name: "Maya Lindholm", company: "Northwind Labs", type: "hiring-manager", title: "Director of Product", email: "maya@example.com", linkedin: "https://www.linkedin.com/in/example", applicationId: "northwind", applicationIds: ["northwind"], createdAt: at },
  { id: "omar", name: "Omar Haddad", company: "Lumen Health", type: "recruiter", title: "Talent Partner", email: "omar@example.com", applicationId: "lumen", applicationIds: ["lumen"], createdAt: at },
  { id: "ines", name: "Ines Duarte", company: "Tidal Works", type: "recruiter", title: "Recruiter", email: "ines@example.com", applicationId: "tidal", applicationIds: ["tidal"], createdAt: at },
  { id: "jonas", name: "Jonas Weber", company: "Juniper Mobility", type: "interviewer", title: "VP Product", email: "jonas@example.com", applicationId: "juniper", applicationIds: ["juniper"], createdAt: at },
  { id: "priya", name: "Priya Nair", company: "Orchard Bank", type: "peer", title: "Product Manager", linkedin: "https://www.linkedin.com/in/example2", applicationId: "orchard", applicationIds: ["orchard"], createdAt: at },
];
const mail = (id: string, subject: string, from: string, to: string) => ({ provider: "gmail" as const, messageId: id, threadId: `t-${id}`, rfcId: null, subject, from, to });
export const touches: Touch[] = [
  { id: "t1", contactId: "omar", applicationId: "lumen", direction: "out", kind: "outreach", at: "2026-03-02", body: "Hello Omar, I just applied for the Product Manager role.", createdAt: at - 14 * 24 * H },
  { id: "t2", contactId: "omar", applicationId: "lumen", direction: "out", kind: "followup", at: "2026-03-08", body: "Hello Omar, a short note to follow up.", channel: "Email", contactName: "Omar Haddad", createdAt: at - 8 * 24 * H },
  { id: "t3", contactId: "ines", applicationId: "tidal", direction: "out", kind: "outreach", at: "2026-03-09", body: "Hello Ines, thank you for reading my application.", mail: mail("m1", "Senior Product Manager", "alex@example.com", "ines@example.com"), domain: "example.com", createdAt: at - 7 * 24 * H },
  { id: "t4", contactId: "ines", applicationId: "tidal", direction: "in", kind: "reply", at: "2026-03-13", body: "Could you talk on Thursday at 10?", replyType: null, mail: mail("m2", "Re: Senior Product Manager", "ines@example.com", "alex@example.com"), domain: "example.com", matchReason: "thread", createdAt: at - 3 * 24 * H },
  { id: "t5", contactId: "jonas", applicationId: "juniper", direction: "out", kind: "outreach", at: "2026-03-10", body: "Hello Jonas, I look forward to meeting you.", createdAt: at - 6 * 24 * H },
  { id: "t6", contactId: "jonas", applicationId: "juniper", direction: "in", kind: "reply", at: "2026-03-12", body: "We would like you to meet the team next week.", replyType: "Interview", createdAt: at - 4 * 24 * H },
  { id: "t7", contactId: "", applicationId: null, direction: "in", kind: "reply", at: "2026-03-14", body: "Your application is with the team.", mail: mail("m3", "Your application", "jobs@orchard.example", "alex@example.com"), domain: "orchard.example", needsApplication: true, contactName: "Orchard Bank", createdAt: at - 2 * 24 * H },
];
const ev = (id: string, applicationId: string, from: StatusEvent["from"], to: StatusEvent["to"], day: string): StatusEvent => ({ id, applicationId, from, to, at: day, source: "web", createdAt: at });
export const statusEvents: StatusEvent[] = [
  ev("e1", "lumen", "evaluated", "applied", "2026-03-02"), ev("e2", "orchard", "evaluated", "applied", "2026-03-12"), ev("e3", "tidal", "applied", "responded", "2026-03-13"),
  ev("e4", "juniper", "responded", "interview", "2026-03-11"), ev("e5", "cobalt", "interview", "offer", "2026-03-14"), ev("e6", "marble", "applied", "rejected", "2026-03-05"), ev("e7", "sable", "evaluated", "applied", "2026-02-10"),
];
export const mailbox: MailboxSettings = { accounts: { gmail: { email: "alex@example.com", connectedAt: at, lastSyncAt: at } }, defaultProvider: "gmail" };
const suggestion = (s: Partial<MailSuggestion> & Pick<MailSuggestion, "id" | "name" | "company">): MailSuggestion => ({ email: `${s.id}@example.com`, domain: "example.com", applicationId: null, status: "pending", kind: "person", count: 1, firstSeenAt: at, lastSeenAt: at, createdAt: at,
  last: { provider: "gmail", messageId: s.id, threadId: s.id, rfcId: null, subject: "Your application", body: "I work with Omar and have a question about your start date.", receivedAt: at, at: TODAY }, ...s });
export const mailSuggestions: MailSuggestion[] = [suggestion({ id: "lena", name: "Lena Fischer", company: "Lumen Health", applicationId: "lumen" }), suggestion({ id: "sam", name: "Sam Okafor", company: "Pebble Travel", kind: "lead" })];
export const workbook = { "master-cv": { cv: CV }, contact: { name: "Alex Rivera", email: "alex@example.com" }, headline: { headline: "Product manager, payments" }, roles: { roles: "Senior Product Manager" } };

/** The sample with one application changed. */
export const withApp = (id: string, patch: Partial<Application>) => ({ applications: applications.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
const answer = (id: string, kind: LibraryKind, question: string, value: string, edited: boolean): LibraryEntry & { id: string } => ({ id, key: id, question, kind, value, edited, type: "text", company: "Lumen Health", role: "Product Manager", applicationId: "lumen", uses: 2, createdAt: at, updatedAt: at });
export const answerLibrary = [answer("notice", "reusable", "What is your notice period?", "Four weeks.", true), answer("salary", "sensitive", "What salary do you expect?", "It depends on the full offer.", true), answer("why", "essay", "Why do you want to work here?", "You are opening the market I know best.", false)];

export const all = { applications, contacts, touches, statusEvents, mailbox, mailSuggestions, workbook, answerLibrary };

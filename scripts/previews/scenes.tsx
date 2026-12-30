import { Suspense, act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import ApplyView from "@/components/flow/ApplyView";
import AnswerLibraryView from "@/components/pipeline/AnswerLibraryView";
import ApplyChecklistView from "@/components/pipeline/ApplyChecklistView";
import CvStudioView from "@/components/pipeline/CvStudioView";
import AnswersSheet from "@/components/pipeline/kit/AnswersSheet";
import MessagingView from "@/components/pipeline/MessagingView";
import TrackerView from "@/components/pipeline/TrackerView";
import { TextProvider } from "@/components/text/TextProvider";
import { SheetInline } from "@/components/tracker/Sheet";
import type { PeopleResearch } from "@/lib/pipeline/peopleResearch";
import { PITCH_SOURCE } from "@/lib/pipeline/pitch";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { TextMap } from "@/lib/text/types";
import * as sample from "./sample";
import { answer, world } from "./stubs";

/** What a scene may do to the screen before it is kept: press a button by its words or label, or type. */
interface Hands { press: (words: string, nth?: number, starts?: boolean) => Promise<void>; type: (selector: string, value: string) => Promise<void>; tick: (name: string, nth: number) => Promise<void>; file: (name: string, text: string) => Promise<void>; drop: (card: string, column: string) => Promise<void> }
/** Which page of the editor a scene is for: one file each, so the editor fetches only the page in view. */
export type Page = "board" | "kit" | "followups";
export interface Scene { name: string; page: Page; view: ReactElement; search?: string; path?: string; data?: Record<string, unknown>; prefs?: Record<string, string>; answers?: Record<string, unknown>; act?: (h: Hands) => Promise<void> }

const board = <TrackerView />, kit = <ApplyView />, due = <MessagingView />;
const LIST = { "jh:pipeline-layout": "list" }, VIEW = JSON.stringify([{ name: "Strong", tab: "ALL", q: "", min: 4 }]);
const { withApp } = sample, none = { applications: [], contacts: [], touches: [], statusEvents: [], mailSuggestions: [] };
const onBoard = (name: string, s: Partial<Scene> = {}): Scene => ({ name, page: "board", view: board, path: "/pipeline", ...s });
const inKit = (name: string, search: string, s: Partial<Scene> = {}): Scene => ({ name, page: "kit", view: kit, path: "/apply", search: `id=northwind&${search}`, ...s });
const inDue = (name: string, s: Partial<Scene> = {}): Scene => ({ name, page: "followups", view: due, path: "/followups", ...s });
const row = (patch: Parameters<typeof withApp>[1]) => ({ data: withApp("northwind", patch) });
const loading = { data: { ...none, loading: true } };
const people: PeopleResearch = { at: sample.TODAY, note: "", unconfirmed: ["a peer on the team"], targets: [
  { name: "Maya Lindholm", title: "Director of Product", type: "hiring-manager", why: "She leads the team this role joins.", hook: "Her post about the Berlin office.", linkedin: "https://www.linkedin.com/in/example", source: "https://example.com/team" } as never,
  { name: "Theo Brandt", title: "Talent Partner", type: "recruiter", why: "He posted the role.", hook: "", linkedin: "", source: "https://example.com/jobs" } as never] };
const linked = { contacts: sample.contacts.filter((c) => c.id !== "maya") };
const MAIL = "Subject: Product manager for Berlin\n\nHello Maya,\n\nI opened three markets at Harbor Pay.\n\nAlex";
const SPONSORS = { employers: [
  { query: "Lumen Health", verdict: "licensed", skilledWorker: true, candidateCount: 1, candidates: [], organisations: [{ name: "Lumen Health Ltd", ratings: ["A rating"], routes: ["Skilled Worker"], town: "London" }] },
  { query: "Orchard Bank", verdict: "licensed", skilledWorker: false, candidateCount: 1, candidates: [], organisations: [{ name: "Orchard Bank plc", ratings: [], routes: ["Global Business Mobility"], town: "Leeds" }] },
  { query: "Tidal Works", verdict: "ambiguous", skilledWorker: false, candidateCount: 2, candidates: [{ name: "Tidal Works Ltd", town: "Bristol" }], organisations: [] },
  { query: "Cobalt Studio", verdict: "not-found", skilledWorker: false, candidateCount: 0, candidates: [], organisations: [] }],
  totals: { employers: 4, licensed: 2, ambiguous: 1, notFound: 1, unconfirmed: 1, licensedOtherRouteOnly: 1 }, footer: "Not found means unconfirmed.", register: { published: "2026-03-13", organisations: 120000, organisationCount: 120000 }, published: "2026-03-13", organisations: 120000, organisationCount: 120000 };
const INVITE = "Subject: Interview with Lumen Health\n\nHello Alex, we would like to invite you to an interview for the Product Manager role at Lumen Health on Thursday, 19 March 2026 at 10:00.\n\nOmar";
const REJECTION = "Subject: Your application to Lumen Health\n\nDear Alex, thank you for applying for the Product Manager role at Lumen Health. Unfortunately, we have decided to move forward with other candidates.\n\nOmar";
const NUDGE = "Hello Omar,\n\nA short note about the Product Manager role. I opened three markets at Harbor Pay and would like to do it with you.\n\nAlex";
const CSV = "First Name,Last Name,URL,Email Address,Company,Position,Connected On\nNora,Klein,https://www.linkedin.com/in/example3,,Lumen Health,Engineer,12 Jan 2024\nIvo,Marin,https://www.linkedin.com/in/example4,,Orchard,Designer,03 Feb 2022";
const V = [{ n: 2, at: Date.parse("2026-03-15T10:00:00Z"), text: sample.LETTER }, { n: 1, at: Date.parse("2026-03-14T10:00:00Z"), text: "Dear team" }];
const runningDraft = (key: string) => ({ draftRuns: { [key]: { id: "r1", status: "running" as const, startedAt: Date.parse(`${sample.TODAY}T08:59:00Z`), updatedAt: 0 } } });

// In order: a text is shown in the first scene that has it, so the everyday screens come first.
export const SCENES: Scene[] = [
  onBoard("Board"),
  onBoard("Board, filters open", { act: (h) => h.press("Filters") }),
  onBoard("Board, More menu", { act: (h) => h.press("More") }),
  onBoard("Board, one column closed", { act: (h) => h.press("Collapse all") }),
  onBoard("Board, with roles in the inbox", { data: { applications: [...sample.inbox, ...sample.applications] } }),
  onBoard("Board, as a list", { prefs: LIST }),
  onBoard("Board list, More menu", { prefs: LIST, act: (h) => h.press("More") }),
  onBoard("Board list, saved views", { prefs: { ...LIST, "jh:pipeline-views": VIEW, "career-ops:pipeline-views": VIEW }, act: async (h) => { await h.press("Filters"); await h.press("Saved views"); } }),
  onBoard("Board list, saving a view", { prefs: LIST, act: async (h) => { await h.press("Filters"); await h.press("Saved views"); await h.press("Save this view…"); } }),
  onBoard("Board list, a market chosen", { prefs: LIST, act: async (h) => { await h.press("Filters"); await h.press("Hidden market"); await h.press("Offer", 0, true); } }),
  onBoard("Board list, changing rows in bulk", { prefs: LIST, act: async (h) => { await h.press("More"); await h.press("Change status or market in bulk"); } }),
  onBoard("Board list, all statuses", { prefs: LIST, act: (h) => h.press("+ empty") }),
  onBoard("Board list, visa sponsors", { prefs: LIST, act: async (h) => { await h.press("More"); await h.press("Check visa sponsors"); await h.press("UK sponsor licences", 0, true); } }),
  onBoard("Board list, visa sponsors checked", { prefs: LIST, answers: { "/api/sponsor-check": SPONSORS }, act: async (h) => { await h.press("More"); await h.press("Check visa sponsors"); await h.press("UK sponsor licences", 0, true); await h.press("Check ", 0, true); } }),
  onBoard("Board list, checking visa sponsors", { prefs: LIST, act: async (h) => { await h.press("More"); await h.press("Check visa sponsors"); await h.press("UK sponsor licences", 0, true); await h.press("Check ", 0, true); } }),
  onBoard("Board list, bulk changes on", { prefs: LIST, act: async (h) => { await h.press("More"); await h.press("Change status or market in bulk"); await h.press("More"); } }),
  onBoard("Board list, no role in this market", { prefs: LIST, act: async (h) => { await h.press("Filters"); await h.press("Hidden market"); await h.press("Responded", 0, true); await h.press("Hidden market"); } }),
  onBoard("Board list, nothing found", { prefs: LIST, act: (h) => h.type("input[type=search]", "zzz") }),
  onBoard("Board list, empty", { prefs: LIST, data: none }),
  onBoard("Board list, loading", { prefs: LIST, ...loading }),
  onBoard("Board, closing a role", { act: async (h) => h.drop("Cobalt Studio", "Closed") }),
  onBoard("Board, with a pitch", { data: withApp("fable", { source: PITCH_SOURCE, url: "", state: "evaluated" }), prefs: LIST }),
  onBoard("Add an application, saving", { search: "add=1", act: async (h) => { await h.type("[role=dialog] input", "Lumen Health"); await h.type("[role=dialog] textarea", sample.JD); } }),
  onBoard("Board turned off", { prefs: { "jh:pipeline-board": "off" }, act: (h) => h.press("More") }),
  onBoard("Add an application", { search: "add=1" }),

  inKit("Application kit", "", row({ research: undefined, outreach: { note: "x" } })),
  inKit("Application kit, skipping a role", "", { act: (h) => h.press("Skip this role") }),
  { name: "Application kit, no role yet", page: "kit", view: kit, path: "/apply", data: none },
  { name: "Application kit, loading", page: "kit", view: kit, path: "/apply", ...loading },
  inKit("Application kit, a pitch", "step=submit", row({ source: PITCH_SOURCE, url: "", report: undefined })),
  inKit("Application kit, a pitch, marking it sent", "step=submit", { ...row({ source: PITCH_SOURCE, url: "" }), act: (h) => h.press("I sent the pitch") }),
  inKit("Application kit, marking a skip", "", { act: async (h) => { await h.press("Skip this role"); await h.press("Mark as Skip"); } }),
  inKit("Company research, saved", "step=outreach"),
  inKit("Company research, running", "step=outreach", row({ research: "", tailoredCv: sample.CV, ...runningDraft("research") })),
  inKit("People", "step=outreach&tool=people", { data: { ...linked } }),
  inKit("People, someone you know", "step=outreach&tool=people", { data: { contacts: sample.contacts.map((c) => (c.id === "maya" ? { ...c, applicationId: null, applicationIds: [] } : c)) } }),
  inKit("People, found", "step=outreach&tool=people", { data: { ...withApp("northwind", { people }), ...linked } }),
  inKit("People, searching", "step=outreach&tool=people", { data: linked, act: (h) => h.press("Find someone at Northwind Labs") }),
  inKit("Email", "step=outreach&tool=email"),
  inKit("Email, no one to write to", "step=outreach&tool=email", { data: linked }),
  inKit("Email, drafted", "step=outreach&tool=email", { ...row({ email: "Subject: Product manager for Berlin\n\nHello Maya,\n\nI opened three markets at Harbor Pay.\n\nAlex", cvPayload: sample.PAYLOAD, coverLetter: sample.LETTER }) }),
  inKit("LinkedIn note", "step=outreach&tool=email", { ...row({ linkedinNotes: { maya: "Hello Maya, I opened three markets at Harbor Pay and would like to connect." } }), act: (h) => h.tick("em-channel", 1) }),

  inKit("LinkedIn note, nothing yet", "step=outreach&tool=email", { act: (h) => h.tick("em-channel", 1) }),
  inKit("LinkedIn note, writing", "step=outreach&tool=email", { act: async (h) => { await h.tick("em-channel", 1); await h.press("Draft the note"); } }),
  inKit("LinkedIn note, too long, no profile", "step=outreach&tool=email", { data: { ...withApp("northwind", { linkedinNotes: { maya: "I opened three markets at Harbor Pay. ".repeat(6) } }), contacts: sample.contacts.map((c) => (c.id === "maya" ? { ...c, linkedin: "" } : c)) }, act: (h) => h.tick("em-channel", 1) }),
  inKit("LinkedIn note, marked sent", "step=outreach&tool=email", { ...row({ linkedinNotes: { maya: "Hello Maya, I would like to connect." } }), answers: { save: true }, act: async (h) => { await h.tick("em-channel", 1); await h.press("Mark sent"); } }),
  inKit("Email, more kinds", "step=outreach&tool=email", { act: async (h) => { await h.press("Something went wrong with the process instead?"); await h.tick("em-v", 3); } }),
  inKit("Email, sending", "step=outreach&tool=email", { ...row({ email: MAIL }), act: (h) => h.press("Send from Gmail", 0, true) }),
  inKit("Email, no mailbox", "step=outreach&tool=email", { data: { ...withApp("northwind", { email: MAIL }), mailbox: null } }),
  inKit("Email, no address", "step=outreach&tool=email", { data: { ...withApp("northwind", { email: MAIL }), contacts: sample.contacts.map((c) => (c.id === "maya" ? { ...c, email: "" } : c)) } }),
  inKit("Email, drafted with no one to send it to", "step=outreach&tool=email", { data: { ...withApp("northwind", { email: MAIL }), ...linked } }),
  inKit("Tailored CV", "step=cv"),
  inKit("Tailored CV, drafted", "step=cv", row({ tailoredCv: sample.CV, cvPayload: sample.PAYLOAD, draftVersions: { tailoredCv: [{ n: 2, at: V[0].at, text: sample.CV }, V[1]] } })),
  inKit("Tailored CV, no CV yet", "step=cv", { data: { workbook: {} } }),
  inKit("CV PDF", "step=cv&tool=pdf"),
  inKit("CV PDF, built", "step=cv&tool=pdf", row({ tailoredCv: sample.CV, cvPayload: sample.PAYLOAD, cvPdfAt: "2026-03-14", cvPdfNotes: "Kubernetes is not claimed." })),
  inKit("CV PDF, building", "step=cv&tool=pdf", { act: (h) => h.press("Build the PDF") }),
  inKit("CV PDF, downloading", "step=cv&tool=pdf", { ...row({ tailoredCv: sample.CV, cvPayload: sample.PAYLOAD }), act: (h) => h.press("Download PDF") }),
  inKit("CV PDF, no job description", "step=cv&tool=pdf", row({ jd: "" })),
  inKit("CV PDF, an unclear job description", "step=cv&tool=pdf", row({ jd: "A friendly team in Berlin." })),
  inKit("CV PDF, no CV yet", "step=cv&tool=pdf", { data: { workbook: {}, ...withApp("northwind", { jd: "" }) } }),
  inKit("CV Studio", "step=cv&tool=studio", row({ cvPayload: sample.PAYLOAD })),
  inKit("CV Studio, editing a line", "step=cv&tool=studio", { ...row({ cvPayload: sample.PAYLOAD }), act: (h) => h.press("Edit", 1) }),
  inKit("CV Studio, your own words", "step=cv&tool=studio", { ...row({ cvPayload: sample.PAYLOAD }), act: async (h) => { await h.press("Use original"); await h.press("Hide", 1); await h.press("Edit", 1); await h.type("textarea", "Opened three markets — fast"); await h.press("Use this"); } }),
  inKit("CV Studio, rewriting", "step=cv&tool=studio", { ...row({ cvPayload: sample.PAYLOAD }), act: (h) => h.press("Rewrite with AI", 1) }),
  inKit("CV Studio, rewritten", "step=cv&tool=studio", { ...row({ cvPayload: sample.PAYLOAD }), answers: { "/api/modes": "Opened three payment markets — in one year" }, act: async (h) => { await h.press("Rewrite with AI", 1); await h.press("Rewrite"); } }),
  inKit("CV Studio, saving", "step=cv&tool=studio", { ...row({ cvPayload: sample.PAYLOAD }), act: async (h) => { await h.press("One page"); await h.press("Save"); } }),
  inKit("CV Studio, a new CV since", "step=cv&tool=studio", { data: { workbook: {}, ...withApp("northwind", { cvPayload: sample.PAYLOAD, cvStudioEdits: { sourceHash: "old" } as never }) } }),
  inKit("CV Studio, no PDF yet", "step=cv&tool=studio"),
  { name: "CV Studio, its own page", page: "kit", view: <CvStudioView id="northwind" />, ...row({ cvPayload: sample.PAYLOAD }) },
  { name: "CV Studio, role not found", page: "kit", view: <CvStudioView id="gone" /> },

  inKit("Cover letter", "step=cover"),
  inKit("Cover letter, drafted", "step=cover", row({ coverLetter: sample.LETTER, draftVersions: { coverLetter: V } })),
  inKit("Cover letter, writing", "step=cover", row(runningDraft("coverLetter"))),
  inKit("Cover letter, hidden characters", "step=cover", row({ coverLetter: `${sample.LETTER}\u200b \u2014 \u201cvery\u201d\u200d` })),
  inKit("Cover letter, copied", "step=cover", { ...row({ coverLetter: sample.LETTER }), act: (h) => h.press("Copy") }),
  inKit("Cover letter, a new version", "step=cover", row({ coverLetter: sample.LETTER, ...runningDraft("coverLetter") })),
  inKit("Fill & submit", "step=submit"),
  inKit("Fill & submit, with the extension", "step=submit", { data: { extension: { version: "99.0.0", signedIn: true, email: null } } }),
  inKit("Fill & submit, form opened", "step=submit", { data: { extension: { version: "99.0.0", signedIn: true, email: null }, ...withApp("northwind", { cvPayload: sample.PAYLOAD }) }, act: (h) => h.press("Open the form") }),
  inKit("Fill & submit, old extension", "step=submit", { data: { extension: { version: "0.0.1", signedIn: true, email: null } } }),
  inKit("Fill & submit, extension not connected", "step=submit", { data: { extension: { version: "99.0.0", signedIn: false, email: null } } }),
  inKit("Fill & submit, no link", "step=submit", row({ url: "" })),
  inKit("Fill & submit, a long form", "step=submit&run=fill", row({ url: "https://acme.wd1.myworkdayjobs.com/en-US/jobs/job/1" })),
  { name: "Form answers", page: "kit", view: <AnswersScene /> },
  { name: "Apply checklist", page: "kit", view: <ApplyChecklistView id="northwind" />, ...row({ cvPayload: sample.PAYLOAD, cvPdfAt: "2026-03-14", coverLetter: sample.LETTER, answers: "Four weeks." }) },
  { name: "Apply checklist, nothing drafted", page: "kit", view: <ApplyChecklistView id="northwind" />, data: { workbook: {}, ...withApp("northwind", { url: "" }) } },
  { name: "Apply checklist, marking it applied", page: "kit", view: <ApplyChecklistView id="northwind" />, act: (h) => h.press("Mark applied") },
  { name: "Apply checklist, role not found", page: "kit", view: <ApplyChecklistView id="gone" /> },
  { name: "Answer library", page: "kit", view: <AnswerLibraryView /> },
  { name: "Answer library, editing", page: "kit", view: <AnswerLibraryView />, act: (h) => h.press("Edit") },
  { name: "Answer library, deleting", page: "kit", view: <AnswerLibraryView />, act: (h) => h.press("Delete") },
  { name: "Answer library, saving", page: "kit", view: <AnswerLibraryView />, act: async (h) => { await h.press("Edit"); await h.press("Save"); } },
  { name: "Answer library, loading", page: "kit", view: <AnswerLibraryView />, data: { loading: true } },
  { name: "Answer library, empty", page: "kit", view: <AnswerLibraryView />, data: { answerLibrary: [] } },

  inDue("Follow-ups"),
  inDue("Follow-ups, writing a nudge", { act: async (h) => { await h.press("Draft nudge"); } }),
  inDue("Follow-ups, a nudge drafted", { answers: { "/api/modes": NUDGE }, act: (h) => h.press("Draft nudge") }),
  inDue("Follow-ups, a second draft", { answers: { "/api/modes": NUDGE }, act: async (h) => { await h.press("Draft nudge"); await h.press("Draft again"); } }),
  inDue("Follow-ups, a draft kept for later", { answers: { "/api/modes": NUDGE }, act: async (h) => { await h.press("Draft nudge"); await h.press("Close · keeps this draft"); } }),
  inDue("Follow-ups, sending a nudge", { answers: { "/api/modes": NUDGE }, act: async (h) => { await h.press("Draft nudge"); await h.press("Send from Gmail"); } }),
  inDue("Follow-ups, a nudge sent", { answers: { "/api/modes": NUDGE, "/api/mail/send": { touchId: "x", threaded: true }, save: true }, act: async (h) => { await h.press("Draft nudge"); await h.press("Send from Gmail"); } }),
  inDue("Follow-ups, a nudge without a mailbox", { data: { mailbox: null }, answers: { "/api/modes": NUDGE }, act: (h) => h.press("Draft nudge") }),
  inDue("Follow-ups, a nudge copied", { data: { mailbox: null }, answers: { "/api/modes": NUDGE }, act: async (h) => { await h.press("Draft nudge"); await h.press("Copy message"); } }),
  inDue("Follow-ups, a nudge for LinkedIn", { data: { mailbox: null, touches: sample.touches.filter((t) => t.contactId === "omar"), contacts: sample.contacts.filter((c) => c.id === "omar").map((c) => (c.id === "omar" ? { ...c, email: "", linkedin: "https://www.linkedin.com/in/example5" } : c)) }, answers: { "/api/modes": NUDGE }, act: async (h) => { await h.press("Draft nudge"); await h.press("Copy message"); } }),
  inDue("Follow-ups, a role gone quiet", { data: { touches: [...sample.touches, { ...sample.touches[1], id: "t8", at: "2026-03-01" }, { ...sample.touches[1], id: "t9", at: "2026-03-05" }] }, act: (h) => h.press("Draft nudge") }),
  inDue("Follow-ups, two people on a role", { data: { contacts: [...sample.contacts, { ...sample.contacts[1], id: "kim", name: "Kim Sato", type: "hiring-manager" as const, email: "" }] }, act: (h) => h.press("Draft nudge") }),
  inDue("Follow-ups, hidden characters in a draft", { answers: { "/api/modes": "Hello Omar,\u200b I am still interested \u2014 \u201cvery\u201d.\u200d" }, act: (h) => h.press("Draft nudge") }),
  inDue("Follow-ups, first message", { act: async (h) => { await h.press("Contacts", 0, true); await h.press("Open Priya Nair"); } }),
  inDue("Follow-ups, answering a reply", { act: (h) => h.press("Answer") }),
  inDue("Follow-ups, More menu", { act: (h) => h.press("More") }),
  inDue("Follow-ups, a row's menu", { act: (h) => h.press("More for Tidal Works") }),
  inDue("Follow-ups, a row's history", { act: async (h) => { await h.press("More for Lumen Health"); await h.press("Show follow-up history"); } }),
  inDue("Follow-ups, stopped ones", { act: (h) => h.press("1 retired", 0, true) }),
  inDue("Log a follow-up", { act: async (h) => { await h.press("More for Lumen Health"); await h.press("Log a follow-up"); } }),
  inDue("Pin the next date", { act: async (h) => { await h.press("More for Lumen Health"); await h.press("Pin the next follow-up date"); } }),
  inDue("Stop following up", { act: async (h) => { await h.press("More for Lumen Health"); await h.press("Stop following up"); } }),
  inDue("Follow-ups, a pinned date", { data: withApp("lumen", { followupPin: { date: "2026-03-20", setDate: "2026-03-14" } }) }),
  inDue("Follow-ups, unpinning a date", { data: withApp("lumen", { followupPin: { date: "2026-03-20", setDate: "2026-03-14" } }), act: async (h) => { await h.press("More for Lumen Health"); await h.press("Pin the next follow-up date"); } }),
  inDue("Follow-ups, no contact on a row", { data: { contacts: sample.contacts.filter((c) => c.id !== "omar") } }),
  inDue("Follow-ups, removing one", { act: async (h) => { await h.press("More for Lumen Health"); await h.press("Show follow-up history"); await h.press("Remove follow-up logged", 0, true); } }),
  inDue("Follow-ups, history open", { act: async (h) => { await h.press("More for Lumen Health"); await h.press("Show follow-up history"); await h.press("More for Lumen Health"); } }),
  inDue("Saving a follow-up", { act: async (h) => { await h.press("More for Lumen Health"); await h.press("Log a follow-up"); await h.press("Log follow-up"); } }),
  inDue("Follow-ups, no match", { act: (h) => h.type("input[type=search]", "zzz") }),
  inDue("Follow-ups, no mailbox", { data: { mailbox: null } }),
  inDue("Follow-ups, mailbox to reconnect", { data: { mailbox: { accounts: { gmail: { ...sample.mailbox.accounts!.gmail!, needsReconnect: true } } } } }),
  inDue("Follow-ups, checking for replies", { act: (h) => h.press("Check replies") }),
  inDue("Follow-ups, nobody to chase", { data: none }),
  inDue("Follow-ups, turned off", { data: { cadence: { enabled: false } } }),
  inDue("Follow-ups, loading", loading),
  inDue("Classify a reply", { act: (h) => h.press("Classify") }),
  inDue("Paste an invite", { act: async (h) => { await h.press("More"); await h.press("Paste an invite or rejection"); } }),
  inDue("Classify a reply, choosing", { act: async (h) => { await h.press("Classify"); await h.type("[role=dialog] select", "Interview"); } }),
  inDue("Classify a reply, saving", { act: async (h) => { await h.press("Classify"); await h.type("select[aria-label='Reply type']", "Interview"); await h.press("Save and move to", 0, true); } }),
  inDue("Classify a reply, already there", { act: async (h) => { await h.press("Classify"); await h.type("select[aria-label='Reply type']", "Responded"); } }),
  inDue("Classify a reply, nothing to change", { act: async (h) => { await h.press("Classify"); await h.type("select[aria-label='Reply type']", "Noise"); } }),
  inDue("Classify a reply, reading it", { act: async (h) => { await h.press("Classify"); await h.press("Classify", 1); } }),
  inDue("Paste a reply", { data: { touches: sample.touches.filter((t) => t.direction === "out") }, act: async (h) => { await h.press("More"); await h.press("Paste a reply"); } }),
  inDue("Paste an invite, moving the role", { act: async (h) => { await h.press("More"); await h.press("Paste an invite or rejection"); await h.type("section textarea", INVITE); await h.press("Read it"); await h.press("Move to", 0, true); } }),
  inDue("Paste a rejection", { act: async (h) => { await h.press("More"); await h.press("Paste an invite or rejection"); await h.type("section textarea", REJECTION); await h.press("Read it"); } }),
  inDue("Paste an invite, no such role", { act: async (h) => { await h.press("More"); await h.press("Paste an invite or rejection"); await h.type("section textarea", INVITE.replaceAll("Lumen Health", "Zephyr Foods")); await h.press("Read it"); } }),
  inDue("Paste something else", { act: async (h) => { await h.press("More"); await h.press("Paste an invite or rejection"); await h.type("section textarea", "Hello, the office is closed on Friday."); await h.press("Read it"); } }),
  inDue("Paste an invite, read", { act: async (h) => { await h.press("More"); await h.press("Paste an invite or rejection"); await h.type("section textarea", INVITE); await h.press("Read it"); } }),
  inDue("Mail, a company open", { act: async (h) => { await h.press("Mail", 0, true); await h.press("Tidal Works", 0, true); } }),
  inDue("Mail, tracking a new role", { act: async (h) => { await h.press("Mail", 0, true); await h.press("Tidal Works", 0, true); await h.press("Track as opportunity"); } }),
  inDue("Replies", { act: (h) => h.press("Replies", 0, true) }),
  inDue("Replies, none", { data: { touches: [] }, act: (h) => h.press("Replies", 0, true) }),
  inDue("Replies, none and no mailbox", { data: { touches: [], mailbox: null }, act: (h) => h.press("Replies", 0, true) }),
  inDue("Mail", { act: (h) => h.press("Mail", 0, true) }),
  inDue("Mail, none", { data: { touches: [], mailSuggestions: [] }, act: (h) => h.press("Mail", 0, true) }),
  inDue("Mail, no mailbox", { data: { touches: [], mailSuggestions: [], mailbox: null }, act: (h) => h.press("Mail", 0, true) }),
  inDue("Contacts", { act: (h) => h.press("Contacts", 0, true) }),
  inDue("Contacts, none", { data: none, act: (h) => h.press("Contacts", 0, true) }),
  inDue("Contacts, warm introductions", { act: async (h) => { await h.press("Contacts", 0, true); await h.press("Who do you know there?", 0, true); } }),
  inDue("Contacts, warm introductions found", { act: async (h) => { await h.press("Contacts", 0, true); await h.press("Who do you know there?", 0, true); await h.file("Connections.csv", CSV); await h.tick("checkbox", 0); } }),
  inDue("Contacts, no warm introductions", { act: async (h) => { await h.press("Contacts", 0, true); await h.press("Who do you know there?", 0, true); await h.file("Connections.csv", CSV.replaceAll("Lumen Health", "Zephyr Foods").replaceAll("Orchard", "").replace("Klein,", "Klein,")); } }),
  inDue("Contacts, a conversation", { act: async (h) => { await h.press("Contacts", 0, true); await h.press("Open Omar Haddad"); } }),
  inDue("Add a contact", { act: (h) => h.press("Add contact") }),
];

/** The form-answers sheet opens from the role page. */
function AnswersScene() { const p = usePipeline(); return <SheetInline><AnswersSheet app={p.applications[0]} pipeline={p} onClose={() => {}} /></SheetInline>; }

/** Draw one scene and hand back the page. The words in it are whatever `text` says. */
export async function draw(scene: Scene, text: TextMap, keep: (body: HTMLElement) => string): Promise<string> {
  Object.assign(world, { data: { ...sample.all, ...scene.data }, search: scene.search ?? "", path: scene.path ?? "/", answers: scene.answers ?? {} });
  globalThis.fetch = answer as typeof fetch;
  localStorage.clear();
  for (const [k, v] of Object.entries(scene.prefs ?? {})) localStorage.setItem(k, v);
  const host = document.body.appendChild(document.createElement("div")), root = createRoot(host);
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  await act(async () => root.render(<TextProvider text={text}><Suspense fallback={null}>{scene.view}</Suspense></TextProvider>));
  await settle();
  const read = (s: string | null) => (s ?? "").replace(/[\uE000-\uE005]\d*/g, "").replace(/\s+/g, " ").trim();
  await scene.act?.({
    press: async (words, nth = 0, starts = false) => {
      const is = (t: string) => t === words || (starts && t.toLowerCase().startsWith(words.toLowerCase()));
      const el = [...document.querySelectorAll<HTMLElement>("button, summary, a, [role=menuitem]")].filter((b) => is(read(b.textContent)) || is(read(b.getAttribute("aria-label"))))[nth];
      if (!el) throw new Error(`${scene.name}: nothing to press called “${words}”. There is: ${[...document.querySelectorAll("button, summary, [role=menuitem]")].map((b) => read(b.textContent) || read(b.getAttribute("aria-label"))).join(" | ")}`);
      await act(async () => el.click()); await settle();
    },
    tick: async (name, nth) => { await act(async () => document.querySelectorAll<HTMLElement>(`input[name="${name}"], input[type=${name}]`)[nth].click()); await settle(); },
    drop: async (card, column) => {
      let held = "";
      const from = [...document.querySelectorAll<HTMLElement>("[draggable=true]")].find((e) => read(e.textContent).includes(card))!, to = [...document.querySelectorAll<HTMLElement>("section, button")].find((e) => read(e.getAttribute("aria-label")).includes(column))!;
      const fire = (el: HTMLElement, type: string) => act(async () => { el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer: { setData: (_: string, v: string) => { held = v; }, getData: () => held, effectAllowed: "", dropEffect: "" } })); });
      await fire(from, "dragstart"); await fire(to, "dragover"); await fire(to, "drop"); await settle();
    },
    file: async (name, text) => {
      const el = document.querySelector<HTMLInputElement>("input[type=file]")!;
      Object.defineProperty(el, "files", { value: [Object.assign(new Blob([text]), { name })], configurable: true });
      await act(async () => el.dispatchEvent(new Event("change", { bubbles: true }))); await settle(); await settle();
    },
    type: async (selector, value) => {
      const el = document.querySelector<HTMLInputElement>(selector);
      if (!el) throw new Error(`${scene.name}: no ${selector}`);
      await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); });
      await settle();
    },
  });
  // An open sheet is the scene; the page behind it has its own.
  const html = keep(document.querySelector<HTMLElement>("[role=dialog]") ?? host);
  await act(async () => root.unmount());
  host.remove();
  return html;
}

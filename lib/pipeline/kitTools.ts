import type { DraftKey } from "@/components/pipeline/kit/DraftSheet";
import type { Application } from "./types";

// The application page's two tool lists, moved here unchanged so the flow pages (/apply, /interview, /close) read the
// same labels and copy. lib/pipeline/kit.ts is something else: the New application kit's parser.

export interface KitTool { key: DraftKey; slug: string; label: string; body: string }

// The application kit: what career-ops drafts for one posting once it scores — in the order you need them.
export const KIT: KitTool[] = [
  { key: "research", slug: "research", label: "Company research", body: "What they build, what moved lately, how engineering works, who they're up against — and your angle." },
  { key: "tailoredCv", slug: "tailored-cv", label: "Tailored CV", body: "Your CV reordered for this posting — nothing added." },
  { key: "cvPayload", slug: "cv-pdf", label: "CV PDF", body: "career-ops' PDF: the tailored CV in the ATS-clean template, rendered and downloaded." },
  { key: "coverLetter", slug: "cover-letter", label: "Cover letter", body: "Four answers from you, then 350–420 words from your CV." },
  { key: "answers", slug: "answers", label: "Form answers", body: "Paste the form's questions; get one answer each, ready to paste." },
  { key: "email", slug: "email", label: "Email", body: "To a recruiter, a referral, a cold reach, or when something broke." },
];
// The interview and offer stages — career-ops' interview suite and offer-prep, in the order they happen.
export const INTERVIEW: KitTool[] = [
  { key: "interviewPrep", slug: "prep", label: "Interview prep", body: "Who you'll meet, what each is checking, the questions with your answers, which story answers which." },
  { key: "interviewPlan", slug: "plan", label: "Prep plan", body: "Time blocks from now to the interview, sized to your gaps — and a calendar file to import them." },
  { key: "practice", slug: "practice", label: "Practice a round", body: "A mock interview, one question at a time, feedback after each answer." },
  { key: "debrief", slug: "debrief", label: "Debrief a round", body: "What was asked, what landed, the gaps to close before the next one." },
  { key: "redFlags", slug: "red-flags", label: "Red flags", body: "Even if you win — is the company safe to join? From how the interviewers behaved." },
  { key: "offerPrep", slug: "offer", label: "Offer walk-through", body: "Every clause in plain English, the questions for your lawyer, the items to raise." },
  { key: "salaryGap", slug: "salary-gap", label: "Salary gap", body: "The offer against your range, your floor and the posted band — and what to say." },
];

type KitFields = Pick<Application, "research" | "tailoredCv" | "cvPayload" | "coverLetter" | "answers" | "email" | "outreach">;

/** Any kit draft on the row: one of the KIT drafts (the fields the application page counts as done) or an outreach
 *  message from the New application kit. Decides Evaluate vs Apply — derived, no status and no new field. */
export function kitStarted(app: KitFields): boolean {
  if (KIT.some((k) => !!(app as Partial<Record<DraftKey, unknown>>)[k.key])) return true;
  return !!app.outreach && Object.values(app.outreach).some((v) => typeof v === "string" && v.trim() !== "");
}

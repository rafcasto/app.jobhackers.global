"use client";

import { useState } from "react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./DraftSheet";

const VARIANTS = [
  { key: "hr_application", label: "Application to a recruiter", help: "Your CV attached, for a posted role. Formal, concise." },
  { key: "referral_request", label: "Referral request", help: "Asking a contact to refer you or point you to the right person. Warm, easy to forward." },
  { key: "cold_application", label: "Cold application", help: "No posted role. Value first, one specific ask." },
  { key: "process_stuck", label: "Something broke", help: "A form that won't submit, a dead link, a scheduling page that fails — one precise ask." },
  { key: "confirmed_time_noshow", label: "They didn't call", help: "A confirmed time came and went. Time-anchored, not apologetic." },
] as const;

// career-ops' email mode: five variants, subject + body, the attachment checklist. Draft only — the member
// pastes it into their mail client and presses send.
export default function EmailSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const [variant, setVariant] = useState<(typeof VARIANTS)[number]["key"]>("hr_application");
  const [to, setTo] = useState("");
  const [notes, setNotes] = useState("");
  const v = VARIANTS.find((x) => x.key === variant)!;
  const needsNotes = variant === "process_stuck" || variant === "confirmed_time_noshow";
  const ready = !needsNotes || notes.trim().length > 0;

  const buildAsk = () => [
    postingContext(app),
    `\nVariant: ${variant}.`,
    to.trim() ? `Recipient: ${to.trim()}.` : "Recipient unknown — a neutral greeting.",
    `On this row: ${app.tailoredCv ? "a tailored CV exists" : "no tailored CV"}; ${app.coverLetter ? "a cover letter exists" : "no cover letter"}.`,
    notes.trim() ? `What the member says about the situation (their words, usable as given):\n${notes.trim()}` : "",
    `Today's date: ${pipeline.today}.`,
  ].filter(Boolean).join("\n");

  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="email" saveKey="email" fileStem="email"
      title={`Email — ${app.company}`} eyebrow={`Tracker · ${app.role}`} runLabel="Draft the email"
      description="Subject and body, ready to paste into your mail client. Never sent from here."
      ready={ready} notReady={variant === "process_stuck" ? "Say what broke: which step, what you saw, when (with timezone), what you already retried." : "Give the confirmed time and who confirmed it."}
      inputs={<>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="em-v">What kind of email</label>
            <select id="em-v" className="field h-11 py-0" value={variant} onChange={(e) => setVariant(e.target.value as typeof variant)}>{VARIANTS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
            <p className="mt-1 text-xs text-jh-mute">{v.help}</p>
          </div>
          <div><label className="label" htmlFor="em-to">To (name, optional)</label><input id="em-to" className="field h-11 py-0" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Jane Smith, Talent Partner" /></div>
        </div>
        <div>
          <label className="label" htmlFor="em-notes">{needsNotes ? "What happened" : "Anything the email should know (optional)"}</label>
          <textarea id="em-notes" className="field resize-none text-[15px]" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder={variant === "process_stuck" ? "The Workday form reloads on Submit with no error — tried Chrome and Safari, 3 Dec 21:10 and 21:40 NZDT. Assessment window closes Friday." : variant === "confirmed_time_noshow" ? "Sam confirmed Thursday 2pm NZDT by email on Monday; no call came." : variant === "referral_request" ? "Priya and I worked together at Xero in 2022." : "Application reference, who sent you the role, anything they said."} />
        </div>
      </>}
      buildAsk={buildAsk} />
  );
}

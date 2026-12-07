"use client";

import { useState } from "react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./DraftSheet";

// career-ops' interview-prep: process overview, audience map, likely questions per audience with result-first
// answers, Story bank mapping, the technical checklist, company signals. No web here — the process facts are
// what the member knows; derived questions are tagged [inferred from JD].
export default function InterviewPrepSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const [process, setProcess] = useState("");
  const [stated, setStated] = useState("");

  const buildAsk = () => [
    `Prepare me for the interview process at ${app.company} for ${app.role}.`,
    postingContext(app),
    app.research ? `\nCompany research already on this row:\n\n${app.research.slice(0, 8_000)}` : "",
    process.trim() ? `\nWhat I know about the process (rounds, who, when, platform):\n${process.trim()}` : "\nI don't know the process yet — mark it unknown and prep the usual first two audiences.",
    stated.trim() ? `\nNumbers or facts I've already told an interviewer: ${stated.trim()}` : "",
  ].filter(Boolean).join("\n");

  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="interview-prep" saveKey="interviewPrep" fileStem="interview-prep"
      title={`Interview prep — ${app.company}`} eyebrow={`Tracker · ${app.role}`} runLabel="Build the prep"
      description="Who you'll meet and what each of them is really checking, the questions to expect with result-first answers from your own CV, which story answers which, and what to say to whom."
      inputs={<>
        <div>
          <label className="label" htmlFor="ip-process">What you know about the process</label>
          <textarea id="ip-process" className="field resize-none text-[15px]" rows={4} value={process} onChange={(e) => setProcess(e.target.value)} placeholder={"Round 1: 30 min with Sam (Talent), Thursday, Google Meet.\nRound 2: 60 min technical with two engineers, next week.\nThen a 45 min call with the hiring manager."} />
          <p className="mt-1 text-xs text-jh-mute">Rounds, names, titles, dates, the platform. Paste the scheduling email if you have one. Unknown is fine — it says so rather than guessing.</p>
        </div>
        <div><label className="label" htmlFor="ip-stated">Already stated to an interviewer (optional)</label><input id="ip-stated" className="field h-11 py-0" value={stated} onChange={(e) => setStated(e.target.value)} placeholder="Told the recruiter 190k on Monday; four weeks' notice" /></div>
      </>}
      buildAsk={buildAsk} />
  );
}

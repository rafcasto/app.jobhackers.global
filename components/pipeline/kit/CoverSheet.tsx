"use client";

import { useState } from "react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./DraftSheet";

const TONES = [
  { key: "formal", label: "Formal", help: "structured, respectful distance — enterprise and corporate postings" },
  { key: "direct", label: "Direct", help: "plain sentences, no pleasantries, straight to the point" },
  { key: "conversational", label: "Conversational", help: "warm but professional — reads like a thoughtful person" },
  { key: "mirror", label: "Mirror the posting", help: "match whatever register the company used" },
] as const;

// career-ops' cover mode: the four questions it asks before it writes a word (why this role · what problem ·
// your opening move · tone), the gap decisions, then the letter. The member's answers are the only text the
// letter may use that isn't in the Master CV.
export default function CoverSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const [angle, setAngle] = useState("");
  const [problem, setProblem] = useState("");
  const [approach, setApproach] = useState("");
  const [tone, setTone] = useState<(typeof TONES)[number]["key"]>("direct");
  const [to, setTo] = useState("");
  const [gaps, setGaps] = useState("");
  const ready = angle.trim().length > 0 && problem.trim().length > 0 && approach.trim().length > 0;

  const buildAsk = () => [
    postingContext(app),
    "\nThe member's answers (their own words — usable as given):",
    `A. Why this role / company: ${angle.trim()}`,
    `B. The problem I would solve for them: ${problem.trim()}`,
    `C. How I would approach it — my opening move: ${approach.trim()}`,
    `D. Tone: ${TONES.find((t) => t.key === tone)?.label} — ${TONES.find((t) => t.key === tone)?.help}.`,
    to.trim() ? `Address it to: ${to.trim()}.` : "No named recipient — omit the salutation.",
    gaps.trim() ? `How to handle gaps the posting raises (domain, start date, language, title): ${gaps.trim()}` : "Gaps: address none unless the member's answers already do.",
    `Today's date: ${pipeline.today}.`,
  ].join("\n");

  const field = "field resize-none text-[15px]";
  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="cover" saveKey="coverLetter" fileStem="cover"
      title={`Cover letter — ${app.company}`} eyebrow={`Tracker · ${app.role}`} runLabel="Write the letter"
      description="Four answers first — the letter is built from them and your Master CV, nothing else. 350–420 words, achievements with their figures, no filler."
      ready={ready} notReady="Answer A, B and C before drafting — the letter has nothing to say without them."
      inputs={<>
        <div><label className="label" htmlFor="cv-a">A. Why this role, this company?</label><textarea id="cv-a" className={field} rows={2} value={angle} onChange={(e) => setAngle(e.target.value)} placeholder="The scale, the tech ambition, the mission, the stage, the specific thing this role teaches you…" /></div>
        <div><label className="label" htmlFor="cv-b">B. What problem would you solve for them?</label><textarea id="cv-b" className={field} rows={2} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="What the posting, or what you know of the company, says they're struggling with." /></div>
        <div><label className="label" htmlFor="cv-c">C. How would you approach it — your opening move?</label><textarea id="cv-c" className={field} rows={2} value={approach} onChange={(e) => setApproach(e.target.value)} placeholder="One or two sentences. This is the most differentiated part of the letter — make it specific." /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="cv-d">D. Tone</label>
            <select id="cv-d" className="field h-11 py-0" value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}>{TONES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
            <p className="mt-1 text-xs text-jh-mute">{TONES.find((t) => t.key === tone)?.help}</p>
          </div>
          <div><label className="label" htmlFor="cv-to">Addressed to (optional)</label><input id="cv-to" className="field h-11 py-0" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Jane Smith" /></div>
        </div>
        <div><label className="label" htmlFor="cv-gaps">Gaps to address, and how (optional)</label><textarea id="cv-gaps" className={field} rows={2} value={gaps} onChange={(e) => setGaps(e.target.value)} placeholder="e.g. “Say my notice period is 4 weeks” · “Don't mention the domain change” · “German is B1, say so”" /></div>
      </>}
      buildAsk={buildAsk} />
  );
}

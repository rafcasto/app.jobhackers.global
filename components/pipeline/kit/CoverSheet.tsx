"use client";

import { useState } from "react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./DraftSheet";
import { KitWord as Word } from "@/components/pipeline/Words";

const TONES = [
  { key: "formal", label: "Formal", help: "structured, respectful distance — enterprise and corporate postings" },
  { key: "direct", label: "Direct", help: "plain sentences, no pleasantries, straight to the point" },
  { key: "conversational", label: "Conversational", help: "warm but professional — reads like a thoughtful person" },
  { key: "mirror", label: "Mirror the posting", help: "match whatever register the company used" },
] as const;

// career-ops' cover mode, one press: the letter is written from the posting, the evaluation and the member's CV. Its four
// questions (why this role · what problem · your opening move · tone) and the gap decisions are optional steering —
// anything left blank the mode drafts from those sources, never inventing a motive (lib/modes/vendored.ts COVER_INSTRUCTIONS).
export default function CoverSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const [angle, setAngle] = useState("");
  const [problem, setProblem] = useState("");
  const [approach, setApproach] = useState("");
  const [tone, setTone] = useState<(typeof TONES)[number]["key"]>("direct");
  const [to, setTo] = useState("");
  const [gaps, setGaps] = useState("");
  const steered = [angle, problem, approach, to, gaps].filter((v) => v.trim()).length + (tone !== "direct" ? 1 : 0);
  const given = (v: string) => v.trim() || "not given — draft it from the posting, the evaluation and my CV";

  const buildAsk = () => [
    postingContext(app),
    "\nThe member's answers (their own words — usable as given; \"not given\" ones are yours to draft):",
    `A. Why this role / company: ${given(angle)}`,
    `B. The problem I would solve for them: ${given(problem)}`,
    `C. How I would approach it — my opening move: ${given(approach)}`,
    `D. Tone: ${TONES.find((t) => t.key === tone)?.label} — ${TONES.find((t) => t.key === tone)?.help}.`,
    to.trim() ? `Address it to: ${to.trim()}.` : "No named recipient — omit the salutation.",
    gaps.trim() ? `How to handle gaps the posting raises (domain, start date, language, title): ${gaps.trim()}` : "Gaps: address none unless the member's answers already do.",
    `Today's date: ${pipeline.today}.`,
  ].join("\n");

  const field = "field resize-none text-ui";
  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="cover" saveKey="coverLetter" fileStem="cover"
      title={<Word k="kit.cover.cover-letter" v={{ company: app.company }} />} eyebrow={`Tracker · ${app.role}`} runLabel={<Word k="kit.cover.write-the-letter" />}
      description={<Word k="kit.cover.one-press-written-from-the-posting" />}
      inputs={
        <details className="rounded-sm border border-jh-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-jh-ink"><Word k="kit.cover.steer-the-letter" />{" "}<span className="font-normal text-jh-mute"><Word k="kit.cover.optional" />{steered ? ` · ${steered} set` : ""}</span></summary>
          <div className="mt-4 space-y-4">
            <p className="text-sm text-jh-mute">Anything you leave blank is drafted from the posting, the evaluation and your CV. What you write here is the only text the letter may use that isn&rsquo;t in your CV.</p>
            <div><label className="label" htmlFor="cv-a"><Word k="kit.cover.why-this-role-this-company" /></label><textarea id="cv-a" className={field} rows={2} value={angle} onChange={(e) => setAngle(e.target.value)} placeholder="The scale, the tech ambition, the mission, the stage, the specific thing this role teaches you…" /></div>
            <div><label className="label" htmlFor="cv-b"><Word k="kit.cover.what-problem-would-you-solve-for" /></label><textarea id="cv-b" className={field} rows={2} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="What the posting, or what you know of the company, says they're struggling with." /></div>
            <div><label className="label" htmlFor="cv-c"><Word k="kit.cover.your-opening-move" /></label><textarea id="cv-c" className={field} rows={2} value={approach} onChange={(e) => setApproach(e.target.value)} placeholder="One or two sentences — the most differentiated part of the letter." /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="cv-d"><Word k="kit.cover.tone" /></label>
                <select id="cv-d" className="field h-11 py-0" value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}>{TONES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
                <p className="mt-1 text-xs text-jh-mute">{TONES.find((t) => t.key === tone)?.help}</p>
              </div>
              <div><label className="label" htmlFor="cv-to"><Word k="kit.cover.addressed-to" /></label><input id="cv-to" className="field h-11 py-0" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Jane Smith" /></div>
            </div>
            <div><label className="label" htmlFor="cv-gaps"><Word k="kit.cover.gaps-to-address-and-how" /></label><textarea id="cv-gaps" className={field} rows={2} value={gaps} onChange={(e) => setGaps(e.target.value)} placeholder="e.g. “Say my notice period is 4 weeks” · “Don't mention the domain change” · “German is B1, say so”" /></div>
          </div>
        </details>
      }
      buildAsk={buildAsk} />
  );
}

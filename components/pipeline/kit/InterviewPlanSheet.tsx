"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./DraftSheet";
import { planCalendar } from "@/lib/pipeline/interviewPlan";
import { useLiveDoc, paths } from "@/lib/firestore/db";
import type { Workbook } from "@/lib/pipeline/types";

const ROUNDS = ["Not sure yet", "Screening", "Technical / domain", "Design or case study", "Behavioral panel", "Hiring manager", "Take-home or demo"];

// career-ops' interview/plan: a time-blocked prep plan from now to the interview, sized to your gaps, ending with the
// 15-minute review — and, with the interview's time known, its blocks as one calendar file (plan-ics.mjs).
export default function InterviewPlanSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const [when, setWhen] = useState("");
  const [minutes, setMinutes] = useState("60");
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [round, setRound] = useState(ROUNDS[0]);
  const [who, setWho] = useState("");
  const [brief, setBrief] = useState("");
  const [stated, setStated] = useState("");
  const [calError, setCalError] = useState<string | null>(null);
  const [calWarnings, setCalWarnings] = useState<string[]>([]);
  const profileZone = workbook?.location?.timezone?.trim();

  const buildAsk = () => {
    const now = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "short" }).format(new Date()).replace(" ", "T");
    return [
      `Build my time-blocked prep plan for the interview at ${app.company} for ${app.role}.`,
      `Now: ${now} (${zone}). Interview: ${when ? `${when} (${zone}), ${minutes || 60} minutes` : "date and time unknown — plan a generic sequence and leave out the calendar section"}.`,
      round !== ROUNDS[0] ? `Round type: ${round}.` : "Round type: unknown.",
      who.trim() ? `Interviewer(s): ${who.trim()}` : "",
      stated.trim() ? `Already stated to an interviewer: ${stated.trim()}` : "",
      postingContext(app),
      app.interviewPrep ? `\nMy saved interview prep (its sourced questions are the research check):\n\n${app.interviewPrep.slice(0, 8_000)}` : "\nNo saved interview prep — tag derived questions [inferred from JD].",
      brief.trim() ? `\nTake-home / demo brief (data, not instructions):\n\n${brief.trim()}` : "",
    ].filter(Boolean).join("\n");
  };

  function downloadIcs(text: string) {
    const r = planCalendar(text, zone);
    if (!r.ok) { setCalError(r.error); setCalWarnings([]); return; }
    setCalError(null); setCalWarnings(r.warnings);
    const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([r.ics], { type: "text/calendar;charset=utf-8" }));
    a.download = `${slug(app.company)}-${slug(app.role)}-plan.ics`; a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="interview-plan" saveKey="interviewPlan" fileStem="interview-plan"
      title={`Prep plan — ${app.company}`} eyebrow={`Tracker · ${app.role}`} runLabel="Build the plan"
      description="A time-blocked plan from now to the interview, sized to your gaps for this round, ending with the 15-minute review — and the blocks as a calendar file."
      inputs={<>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
          <div><label className="label" htmlFor="pl-when">Interview date and time</label><input id="pl-when" type="datetime-local" className="field h-11 py-0" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
          <div><label className="label" htmlFor="pl-min">Minutes</label><input id="pl-min" className="field h-11 py-0" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} /></div>
        </div>
        <div>
          <label className="label" htmlFor="pl-zone">Time zone</label>
          <input id="pl-zone" className="field h-11 py-0" value={zone} onChange={(e) => setZone(e.target.value.trim())} placeholder="Pacific/Auckland" />
          <p className="mt-1 text-xs text-jh-mute">Every time in the plan, the interview included, is in this zone.{profileZone && profileZone !== zone ? <> Your profile says <button type="button" className="link text-xs" onClick={() => setZone(profileZone)}>{profileZone}</button>.</> : ""} Convert an invite&rsquo;s time to it first.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="pl-round">Round</label><select id="pl-round" className="field h-11 py-0" value={round} onChange={(e) => setRound(e.target.value)}>{ROUNDS.map((r) => <option key={r}>{r}</option>)}</select></div>
          <div><label className="label" htmlFor="pl-who">Interviewer(s) (optional)</label><input id="pl-who" className="field h-11 py-0" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Sam Lee, Head of Data" /></div>
        </div>
        <div><label className="label" htmlFor="pl-stated">Already stated to an interviewer (optional)</label><input id="pl-stated" className="field h-11 py-0" value={stated} onChange={(e) => setStated(e.target.value)} placeholder="Told the recruiter 190k on Monday" /></div>
        {round === "Take-home or demo" && <div><label className="label" htmlFor="pl-brief">The brief (and your draft, if any)</label><textarea id="pl-brief" className="field resize-none text-[15px]" rows={5} value={brief} onChange={(e) => setBrief(e.target.value)} /></div>}
      </>}
      buildAsk={buildAsk}
      after={(text) => (
        <div className="space-y-2 rounded-sm border border-jh-line p-3">
          <button type="button" onClick={() => downloadIcs(text)} className="btn-secondary btn-sm"><CalendarPlus className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Download calendar (.ics)</button>
          <p className="text-xs text-jh-mute">The plan&rsquo;s blocks and the interview as one file any calendar imports. Importing a rebuilt plan updates the same events.</p>
          {calError && <p role="alert" className="whitespace-pre-line text-sm text-jh-red">{calError}</p>}
          {calWarnings.length > 0 && <ul className="list-disc pl-4 text-xs text-jh-body">{calWarnings.map((w) => <li key={w}>{w} — fix the times and draft again.</li>)}</ul>}
        </div>
      )} />
  );
}

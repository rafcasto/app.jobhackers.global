"use client";

import { useState } from "react";
import { arrayUnion } from "firebase/firestore";
import { paths, patchDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { ASSESSMENT_DELIVERABLES, assessmentRow, assessmentSummary, deadlineIso, submissionRow, takeHomesOf, type AssessmentRow } from "@/lib/pipeline/assessments";
import { fmtDate } from "./shared";

type Kind = AssessmentRow["kind"];
const EMPTY = { platform: "", subject: "", threshold: "", score: "", stale: "", deadline: "", deliverable: "", url: "" };

// career-ops' assessment-log.mjs on the Interview section: skills tests (platform, subject, threshold, score, what you
// noticed was stale) and take-homes (deadline, deliverable, the brief's link; record the submission). Append-only.
export default function AssessmentsPanel({ app, pipeline: p }: { app: Application; pipeline: Pipeline }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("skills-test");
  const [f, setF] = useState(EMPTY);
  const [zone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<Record<string, string>>({});
  const rows = app.assessments ?? [];
  const tests = rows.filter((r) => r.kind === "skills-test");
  const takeHomes = takeHomesOf(app);
  const byPlatform = assessmentSummary(app).aggregates.byPlatform;
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function append(row: AssessmentRow) {
    if (!p.uid) return;
    await patchDoc(paths.application(p.uid, app.id), { assessments: arrayUnion(row) });
  }
  async function add(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      const fields: Record<string, string> = { kind, platform: f.platform, subject: f.subject };
      if (kind === "skills-test") Object.assign(fields, { threshold: f.threshold, score: f.score, stale: f.stale });
      else {
        if (f.deadline) { const iso = deadlineIso(f.deadline, zone); if (!iso) throw new Error("That deadline isn't a real date and time."); fields.deadline = iso; }
        Object.assign(fields, { deliverable: f.deliverable, "requirements-url": f.url });
      }
      const row = assessmentRow(app, fields, p.today);
      setBusy(true); await append(row); setF(EMPTY); setOpen(false);
    } catch (err) { setError(err instanceof Error ? err.message.replace(/--([a-z-]+)/g, "$1") : "Couldn't add it."); }
    finally { setBusy(false); }
  }
  async function submit(t: AssessmentRow) {
    setError("");
    try { setBusy(true); await append(submissionRow(app, t, p.today, proof[t.subject] ?? "", p.today)); }
    catch (err) { setError(err instanceof Error ? err.message : "Couldn't record it."); }
    finally { setBusy(false); }
  }

  return (
    <section id="assessments" className="space-y-3 rounded-sm border border-jh-line p-3" aria-label="Assessments and take-homes">
      <div className="flex items-center justify-between gap-3">
        <p className="section-label">Assessments and take-homes</p>
        <button type="button" onClick={() => setOpen(!open)} className="quiet text-sm">{open ? "Cancel" : "Log one"}</button>
      </div>
      {rows.length === 0 && !open && <p className="text-sm text-jh-mute">Got a skills test or a take-home? Log it here — it&rsquo;s its own step, not a status, and a take-home&rsquo;s deadline shows on Today.</p>}
      {takeHomes.length > 0 && (
        <ul className="space-y-2">{takeHomes.map((t) => (
          <li key={t.subject} className="text-sm">
            <span className="font-semibold text-jh-ink">Take-home: {t.subject}</span> <span className="text-jh-mute">· {t.platform}{t.deliverable ? ` · ${t.deliverable}` : ""}{t.deadline ? ` · due ${new Date(t.deadline).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : ""}</span>
            {t.requirementsUrl && <> · <a href={t.requirementsUrl} target="_blank" rel="noopener noreferrer" className="link text-sm">brief</a></>}
            {t.submittedAt ? <span className="block text-xs text-rb-green-dark">Submitted {fmtDate(t.submittedAt.slice(0, 10))}{t.proof ? ` — ${t.proof}` : ""}</span> : (
              <span className="mt-1 flex flex-wrap items-center gap-2">
                <input className="field h-8 w-64 py-0 text-sm" value={proof[t.subject] ?? ""} onChange={(e) => setProof({ ...proof, [t.subject]: e.target.value })} placeholder="Proof (link or note), optional" aria-label="Proof of submission" />
                <button type="button" disabled={busy} onClick={() => void submit(t)} className="btn-secondary btn-sm">I submitted it</button>
              </span>
            )}
          </li>
        ))}</ul>
      )}
      {tests.length > 0 && (
        <ul className="space-y-1">{tests.map((r, i) => (
          <li key={i} className="text-sm"><span className="text-jh-ink">{r.platform} — {r.subject}</span> <span className="text-jh-mute">· {fmtDate(r.date)}{r.score !== null ? ` · scored ${r.score}%` : ""}{r.threshold !== null ? ` (pass ${r.threshold}%)` : ""}{r.threshold !== null && r.score !== null ? (r.score >= r.threshold ? " · passed" : " · below the bar") : ""}</span>{r.staleNote && <span className="block text-xs text-jh-mute">Stale: {r.staleNote}</span>}</li>
        ))}</ul>
      )}
      {Object.keys(byPlatform).length > 1 && <p className="text-xs text-jh-mute">{Object.entries(byPlatform).map(([k, v]) => `${k}: ${v.passed} passed, ${v.failed} below, ${v.unknownOutcome} unknown`).join(" · ")}</p>}
      {open && (
        <form onSubmit={add} className="space-y-2">
          <div className="flex gap-3 text-sm">{(["skills-test", "take-home"] as Kind[]).map((k) => <label key={k} className="flex items-center gap-1.5"><input type="radio" name="as-kind" checked={kind === k} onChange={() => setKind(k)} /> {k === "skills-test" ? "Skills test" : "Take-home or demo"}</label>)}</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input className="field h-10 py-0" value={f.platform} onChange={set("platform")} placeholder={kind === "skills-test" ? "Platform — HackerRank, eSkill, Criteria…" : "Channel — email, Greenhouse, Loom…"} aria-label="Platform" required />
            <input className="field h-10 py-0" value={f.subject} onChange={set("subject")} placeholder="Subject — SQL, Excel, case study…" aria-label="Subject" required />
            {kind === "skills-test" ? <>
              <input className="field h-10 py-0" value={f.threshold} onChange={set("threshold")} placeholder="Pass mark % (if shown)" aria-label="Pass mark" />
              <input className="field h-10 py-0" value={f.score} onChange={set("score")} placeholder="Your score % (if shown)" aria-label="Score" />
              <input className="field h-10 py-0 sm:col-span-2" value={f.stale} onChange={set("stale")} placeholder="Anything out of date? e.g. questions on Acrobat 9 (optional)" aria-label="Staleness noticed" />
            </> : <>
              <label className="text-xs text-jh-mute">Deadline ({zone})<input type="datetime-local" className="field mt-1 h-10 py-0" value={f.deadline} onChange={set("deadline")} /></label>
              <label className="text-xs text-jh-mute">Deliverable<select className="field mt-1 h-10 py-0" value={f.deliverable} onChange={set("deliverable")}><option value="">—</option>{ASSESSMENT_DELIVERABLES.map((d) => <option key={d}>{d}</option>)}</select></label>
              <input className="field h-10 py-0 sm:col-span-2" value={f.url} onChange={set("url")} placeholder="Link to the brief (optional)" aria-label="Brief link" />
            </>}
          </div>
          <button type="submit" disabled={busy} className="btn-primary btn-sm">Add</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      <p className="text-xs text-jh-mute">A score with a hidden pass mark proves nothing either way, so it isn&rsquo;t called a pass or a fail. Nothing is submitted from here.</p>
    </section>
  );
}

"use client";

import { useState } from "react";
import { arrayUnion } from "firebase/firestore";
import { Pencil, Trash2 } from "lucide-react";
import { ConfirmBand } from "@/components/tracker/Sheet";
import { patchDoc, patchFromCurrent, paths } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { ASSESSMENT_DELIVERABLES, assessmentRow, assessmentSummary, deadlineIso, deadlineLocal, editedAssessments, submissionRow, takeHomesOf, withoutAssessment, type AssessmentRow } from "@/lib/pipeline/assessments";
import { fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { RECORDS_TEXT } from "@/lib/text/records";

type Kind = AssessmentRow["kind"];
const EMPTY = { platform: "", subject: "", threshold: "", score: "", stale: "", deadline: "", deliverable: "", url: "", submitted: "", proof: "" };
const message = (err: unknown, fallback: string) => (err instanceof Error ? err.message.replace(/--([a-z-]+)/g, "$1") : fallback);

// career-ops' assessment-log.mjs on the Interview section: skills tests (platform, subject, threshold, score, what you
// noticed was stale) and take-homes (deadline, deliverable, the brief's link; record the submission). Each entry can be
// corrected or deleted; a take-home's submission is part of its entry.
export default function AssessmentsPanel({ app, pipeline: p }: { app: Application; pipeline: Pipeline }) {
  const tx = useText(RECORDS_TEXT);
  const [open, setOpen] = useState(false);
  const [zone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<Record<string, string>>({});
  const rows = app.assessments ?? [];
  const tests = rows.filter((r) => r.kind === "skills-test");
  const takeHomes = takeHomesOf(app);
  const byPlatform = assessmentSummary(app).aggregates.byPlatform;

  async function append(row: AssessmentRow) {
    if (!p.uid) return;
    await patchDoc(paths.application(p.uid, app.id), { assessments: arrayUnion(row) });
  }
  async function rewrite(change: (current: Application) => AssessmentRow[]) {
    if (!p.uid) return;
    await patchFromCurrent<Application>(paths.application(p.uid, app.id), (current) => ({ assessments: change(current) }));
  }
  async function submit(t: AssessmentRow) {
    setError("");
    try { setBusy(true); await append(submissionRow(app, t, p.today, proof[t.subject] ?? "", p.today)); }
    catch (err) { setError(message(err, "Couldn't record it.")); }
    finally { setBusy(false); }
  }
  const entryProps = (r: AssessmentRow) => ({
    row: r, zone,
    onSave: (fields: Record<string, string>) => rewrite((current) => editedAssessments(current, r, fields)),
    onDelete: () => rewrite((current) => withoutAssessment(current.assessments ?? [], r)),
  });

  return (
    <section id="assessments" className="space-y-3 rounded-sm border border-jh-line p-3" aria-label="Assessments and take-homes">
      <div className="flex items-center justify-between gap-3">
        <p className="section-label">{tx("records.assessments.assessments-and-take-homes")}</p>
        <button type="button" onClick={() => setOpen(!open)} className="quiet text-sm">{open ? tx("records.assessments.cancel") : tx("records.assessments.log-one")}</button>
      </div>
      {rows.length === 0 && !open && <p className="text-sm text-jh-mute">{tx("records.assessments.got-a-skills-test-or-a")}</p>}
      {takeHomes.length > 0 && (
        <ul className="space-y-2">{takeHomes.map((t) => (
          <Entry key={JSON.stringify(t)} {...entryProps(t)}>
            <span className="font-semibold text-jh-ink">{tx("records.assessments.take-home", { subject: t.subject })}</span> <span className="text-jh-mute">· {t.platform}{t.deliverable ? ` · ${t.deliverable}` : ""}{t.deadline ? ` · due ${new Date(t.deadline).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : ""}</span>
            {t.requirementsUrl && <> · <a href={t.requirementsUrl} target="_blank" rel="noopener noreferrer" className="link text-sm">{tx("records.assessments.brief")}</a></>}
            {t.submittedAt ? <span className="block text-xs text-rb-green-dark">{tx("records.assessments.submitted", { date: fmtDate(t.submittedAt.slice(0, 10)) })}{t.proof ? ` — ${t.proof}` : ""}</span> : (
              <span className="mt-1 flex flex-wrap items-center gap-2">
                <input className="field h-8 w-64 py-0 text-sm" value={proof[t.subject] ?? ""} onChange={(e) => setProof({ ...proof, [t.subject]: e.target.value })} placeholder={tx("records.assessments.proof-link-or-note-optional")} aria-label="Proof of submission" />
                <button type="button" disabled={busy} onClick={() => void submit(t)} className="btn-secondary btn-sm">{tx("records.assessments.i-submitted-it")}</button>
              </span>
            )}
          </Entry>
        ))}</ul>
      )}
      {tests.length > 0 && (
        <ul className="space-y-1">{tests.map((r, i) => (
          <Entry key={`${i}:${JSON.stringify(r)}`} {...entryProps(r)}>
            <span className="text-jh-ink">{r.platform} — {r.subject}</span> <span className="text-jh-mute">· {fmtDate(r.date)}{r.score !== null ? ` · scored ${r.score}%` : ""}{r.threshold !== null ? ` (pass ${r.threshold}%)` : ""}{r.threshold !== null && r.score !== null ? (r.score >= r.threshold ? " · passed" : ` ${tx("records.assessments.below-the-bar")}`) : ""}</span>{r.staleNote && <span className="block text-xs text-jh-mute">{tx("records.assessments.stale", { staleNote: r.staleNote })}</span>}
          </Entry>
        ))}</ul>
      )}
      {Object.keys(byPlatform).length > 1 && <p className="text-xs text-jh-mute">{Object.entries(byPlatform).map(([k, v]) => `${k}: ${v.passed} passed, ${v.failed} below, ${v.unknownOutcome} unknown`).join(" · ")}</p>}
      {open && <AssessmentForm zone={zone} onSave={async (fields) => { await append(assessmentRow(app, fields, p.today)); setOpen(false); }} />}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      <p className="text-xs text-jh-mute">A score with a hidden pass mark proves nothing either way, so it isn&rsquo;t called a pass or a fail. Nothing is submitted from here.</p>
    </section>
  );
}

/** One logged entry with its Edit and Delete. The caller keys it by content, so a saved change closes the form. */
function Entry({ row, zone, onSave, onDelete, children }: {
  row: AssessmentRow; zone: string; onSave: (fields: Record<string, string>) => Promise<void>; onDelete: () => Promise<void>; children: React.ReactNode;
}) {
  const tx = useText(RECORDS_TEXT);
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = `${row.platform} — ${row.subject}`;

  async function remove() {
    setBusy(true); setError("");
    try { await onDelete(); }
    catch (err) { setError(message(err, "Couldn't delete it.")); setMode("view"); }
    finally { setBusy(false); }
  }

  if (mode === "edit") return (
    <li className="rounded-sm border border-jh-line p-3">
      <AssessmentForm row={row} zone={zone} onCancel={() => setMode("view")} onSave={async (fields) => { await onSave(fields); setMode("view"); }} />
    </li>
  );
  return (
    <li className="space-y-2 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 break-words">{children}</div>
        {mode === "view" && (
          <div className="flex shrink-0">
            <button type="button" onClick={() => { setError(""); setMode("edit"); }} className="fl-link" aria-label={`Edit ${name}`}><Pencil className="h-3 w-3" aria-hidden />{" "}{tx("records.assessments.edit")}</button>
            <button type="button" onClick={() => { setError(""); setMode("delete"); }} className="fl-link" aria-label={`Delete ${name}`}><Trash2 className="h-3 w-3" aria-hidden />{" "}{tx("records.assessments.delete")}</button>
          </div>
        )}
      </div>
      {mode === "delete" && <ConfirmBand text={`Delete ${name}?${row.submittedAt ? " Its submission record goes too." : ""} This can't be undone.`} confirmLabel={tx("records.assessments.delete")} cancelLabel={tx("records.assessments.keep-it")} onConfirm={() => void remove()} onCancel={() => setMode("view")} busy={busy} />}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
    </li>
  );
}

/** Log a new entry, or correct one (`row`): its kind is fixed, and a submitted take-home's submission can be changed or cleared. */
function AssessmentForm({ row, zone, onSave, onCancel }: {
  row?: AssessmentRow; zone: string; onSave: (fields: Record<string, string>) => Promise<void>; onCancel?: () => void;
}) {
  const tx = useText(RECORDS_TEXT);
  const [kind, setKind] = useState<Kind>(row?.kind ?? "skills-test");
  const [initial] = useState(() => (!row ? EMPTY : {
    platform: row.platform, subject: row.subject, threshold: row.threshold?.toString() ?? "", score: row.score?.toString() ?? "", stale: row.staleNote ?? "",
    deadline: deadlineLocal(row.deadline, zone), deliverable: row.deliverable ?? "", url: row.requirementsUrl ?? "",
    submitted: row.submittedAt?.slice(0, 10) ?? "", proof: row.proof ?? "",
  }));
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      const fields: Record<string, string> = { kind, platform: f.platform, subject: f.subject };
      if (kind === "skills-test") Object.assign(fields, { threshold: f.threshold, score: f.score, stale: f.stale });
      else {
        // An untouched time keeps the stored value exactly; the inputs show it less precisely.
        if (row?.deadline && f.deadline === initial.deadline) fields.deadline = row.deadline;
        else if (f.deadline) { const iso = deadlineIso(f.deadline, zone); if (!iso) throw new Error("That deadline isn't a real date and time."); fields.deadline = iso; }
        Object.assign(fields, { deliverable: f.deliverable, "requirements-url": f.url });
        if (f.submitted) Object.assign(fields, { "submitted-at": row?.submittedAt && f.submitted === initial.submitted ? row.submittedAt : f.submitted, proof: f.proof });
      }
      setBusy(true); await onSave(fields);
    } catch (err) { setError(message(err, row ? "Couldn't save it." : "Couldn't add it.")); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} className="space-y-2" aria-label={row ? `Edit ${row.platform} — ${row.subject}` : "Log an assessment"}>
      {!row && <div className="flex gap-3 text-sm">{(["skills-test", "take-home"] as Kind[]).map((k) => <label key={k} className="flex items-center gap-1.5"><input type="radio" name="as-kind" checked={kind === k} onChange={() => setKind(k)} /> {k === "skills-test" ? tx("records.assessments.skills-test") : tx("records.assessments.take-home-or-demo")}</label>)}</div>}
      <div className="grid gap-2 sm:grid-cols-2">
        <input className="field h-10 py-0" value={f.platform} onChange={set("platform")} placeholder={kind === "skills-test" ? tx("records.assessments.platform-hackerrank-eskill-criteria") : tx("records.assessments.channel-email-greenhouse-loom")} aria-label="Platform" required />
        <input className="field h-10 py-0" value={f.subject} onChange={set("subject")} placeholder={tx("records.assessments.subject-sql-excel-case-study")} aria-label="Subject" required />
        {kind === "skills-test" ? <>
          <input className="field h-10 py-0" value={f.threshold} onChange={set("threshold")} placeholder={tx("records.assessments.pass-mark-if-shown")} aria-label="Pass mark" />
          <input className="field h-10 py-0" value={f.score} onChange={set("score")} placeholder={tx("records.assessments.your-score-if-shown")} aria-label="Score" />
          <input className="field h-10 py-0 sm:col-span-2" value={f.stale} onChange={set("stale")} placeholder={tx("records.assessments.anything-out-of-date-e-g")} aria-label="Staleness noticed" />
        </> : <>
          <label className="text-xs text-jh-mute">{tx("records.assessments.deadline", { zone })}<input type="datetime-local" className="field mt-1 h-10 py-0" value={f.deadline} onChange={set("deadline")} /></label>
          <label className="text-xs text-jh-mute">{tx("records.assessments.deliverable")}<select className="field mt-1 h-10 py-0" value={f.deliverable} onChange={set("deliverable")}><option value="">—</option>{ASSESSMENT_DELIVERABLES.map((d) => <option key={d}>{d}</option>)}</select></label>
          <input className="field h-10 py-0 sm:col-span-2" value={f.url} onChange={set("url")} placeholder={tx("records.assessments.link-to-the-brief-optional")} aria-label="Brief link" />
          {row?.submittedAt && <>
            <label className="text-xs text-jh-mute">{tx("records.assessments.submitted-on-clear-it-to-reopen")}<input type="date" className="field mt-1 h-10 py-0" value={f.submitted} onChange={set("submitted")} /></label>
            <label className="text-xs text-jh-mute">{tx("records.assessments.proof")}<input className="field mt-1 h-10 py-0" value={f.proof} onChange={set("proof")} disabled={!f.submitted} placeholder={tx("records.assessments.link-or-note-optional")} /></label>
          </>}
        </>}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="btn-primary btn-sm">{row ? (busy ? tx("records.assessments.saving") : tx("records.assessments.save")) : tx("records.assessments.add")}</button>
        {onCancel && <button type="button" onClick={onCancel} disabled={busy} className="quiet text-sm">{tx("records.assessments.cancel")}</button>}
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
    </form>
  );
}

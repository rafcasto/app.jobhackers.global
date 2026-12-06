"use client";

import { useMemo, useState } from "react";
import { Check, ChevronRight, ExternalLink, FileText, Mic, Package, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import EvaluateSheet from "./EvaluateSheet";
import TailorSheet from "./TailorSheet";
import PdfSheet from "./kit/PdfSheet";
import CoverSheet from "./kit/CoverSheet";
import AnswersSheet from "./kit/AnswersSheet";
import EmailSheet from "./kit/EmailSheet";
import ResearchSheet from "./kit/ResearchSheet";
import InterviewPrepSheet from "./kit/InterviewPrepSheet";
import PracticeSheet from "./kit/PracticeSheet";
import DebriefSheet from "./kit/DebriefSheet";
import RedFlagSheet from "./kit/RedFlagSheet";
import OfferPrepSheet from "./kit/OfferPrepSheet";
import SalaryGapSheet from "./kit/SalaryGapSheet";
import type { DraftKey } from "./kit/DraftSheet";
import { ConfirmBand, Sheet, SheetFooter } from "@/components/tracker/Sheet";
import Segmented from "@/components/shell/Segmented";
import { createDoc, mergeDoc, patchDoc, paths, removeDoc, useLiveDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { DISCARD_REASONS, STATE_DESCRIPTION, STATE_GROUPS, STATE_LABEL, TRIAGE_LABEL, isExit, type ApplicationState, type DiscardReason } from "@/lib/pipeline/stages";
import { appendStories, readableReport, storiesFromReport } from "@/lib/pipeline/evaluation";
import { fmtDate, Mono, ScoreMark, SectionHeading, StatePill } from "./shared";

type View = "timeline" | "edit" | "report" | "kit" | "interview";

// The application kit: what career-ops drafts for one posting once it scores — in the order you need them.
const KIT: { key: DraftKey; label: string; body: string }[] = [
  { key: "research", label: "Company research", body: "What they build, what moved lately, how engineering works, who they're up against — and your angle." },
  { key: "tailoredCv", label: "Tailored CV", body: "Your Master CV reordered for this posting — nothing added." },
  { key: "cvPayload", label: "CV PDF", body: "career-ops' PDF: the tailored CV in the ATS-clean template, rendered and downloaded." },
  { key: "coverLetter", label: "Cover letter", body: "Four answers from you, then 350–420 words from your CV." },
  { key: "answers", label: "Form answers", body: "Paste the form's questions; get one answer each, ready to paste." },
  { key: "email", label: "Email", body: "To a recruiter, a referral, a cold reach, or when something broke." },
];
// The interview and offer stages — career-ops' interview suite and offer-prep, in the order they happen.
const INTERVIEW: { key: DraftKey; label: string; body: string }[] = [
  { key: "interviewPrep", label: "Interview prep", body: "Who you'll meet, what each is checking, the questions with your answers, which story answers which." },
  { key: "practice", label: "Practice a round", body: "A mock interview, one question at a time, feedback after each answer." },
  { key: "debrief", label: "Debrief a round", body: "What was asked, what landed, the gaps to close before the next one." },
  { key: "redFlags", label: "Red flags", body: "Even if you win — is the company safe to join? From how the interviewers behaved." },
  { key: "offerPrep", label: "Offer walk-through", body: "Every clause in plain English, the questions for your lawyer, the items to raise." },
  { key: "salaryGap", label: "Salary gap", body: "The offer against your range, your floor and the posted band — and what to say." },
];

// The row's sheet: a status change appends a ledger line (never edits one), the timeline
// is that ledger, the edit view is the row's facts. The destructive confirm is a band, not a modal.
export default function ApplicationSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const [view, setView] = useState<View>("timeline");
  const [state, setState] = useState<ApplicationState>(app.state);
  const [at, setAt] = useState(pipeline.today);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState<DiscardReason | "">(app.discardReason ?? "");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [pdf, setPdf] = useState(false);
  const [kit, setKit] = useState<Exclude<DraftKey, "tailoredCv" | "cvPayload"> | null>(null);
  const [edit, setEdit] = useState({ company: app.company, role: app.role, url: app.url ?? "", industry: app.industry ?? "", source: app.source ?? "", score: app.score?.toString() ?? "", notes: app.notes ?? "" });
  const [triaging, setTriaging] = useState(false);
  const [storiesNote, setStoriesNote] = useState<string | null>(null);
  const uid = pipeline.uid!;
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const stories = useMemo(() => (app.report ? storiesFromReport(app.report) : []), [app.report]);

  /** career-ops' first pass, again — after the posting text changed, or because it never ran. */
  async function rerunTriage() {
    if (!pipeline.user) return;
    setTriaging(true);
    try {
      const token = await pipeline.user.getIdToken();
      const res = await fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [app.id], force: true }) });
      if (!res.ok) throw new Error((await res.text()) || `The first pass answered ${res.status}.`);
    } catch (e) { await patchDoc(paths.application(uid, app.id), { triageStatus: "error", triageError: e instanceof Error ? e.message : "didn't run" }); }
    finally { setTriaging(false); }
  }
  /** Block F's stories into the Story Bank — what career-ops appends to story-bank.md; here, on the member's click, titles already there skipped. */
  async function addStories() {
    const r = appendStories(workbook?.["story-bank"]?.stories ?? "", stories);
    await mergeDoc(paths.workbook(uid), { "story-bank": { stories: r.text } });
    setStoriesNote(r.added ? `${r.added} stor${r.added === 1 ? "y" : "ies"} added to your Story Bank.` : "Every story is already in your Story Bank.");
  }

  const timeline = useMemo(() => pipeline.events.filter((e) => e.applicationId === app.id).sort((a, b) => b.at.localeCompare(a.at) || (b.createdAt ?? 0) - (a.createdAt ?? 0)), [pipeline.events, app.id]);
  const contacts = useMemo(() => pipeline.contacts.filter((c) => c.applicationId === app.id), [pipeline.contacts, app.id]);
  const changed = state !== app.state;

  async function saveStatus() {
    if (!changed) return;
    setBusy(true);
    try {
      await createDoc(paths.statusEvents(uid), { applicationId: app.id, from: app.state, to: state, at, source: "web", note: note.trim() });
      const patch: Record<string, unknown> = { state, stateAt: at };
      if (state === "applied" && !app.appliedAt) patch.appliedAt = at;
      if (isExit(state)) patch.discardReason = reason || null;
      await patchDoc(paths.application(uid, app.id), patch);
      setNote("");
    } finally { setBusy(false); }
  }

  async function saveEdit() {
    setBusy(true);
    try {
      const score = edit.score.trim() === "" ? null : Math.max(0, Math.min(5, Number(edit.score)));
      await patchDoc(paths.application(uid, app.id), { company: edit.company.trim(), role: edit.role.trim(), url: edit.url.trim(), industry: edit.industry.trim(), source: edit.source.trim(), score: Number.isFinite(score as number) ? score : null, notes: edit.notes });
      setView("timeline");
    } finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try { await removeDoc(paths.application(uid, app.id)); onClose(); } finally { setBusy(false); }
  }

  return (
    <Sheet title={`${app.company} — ${app.role}`} eyebrow={`Tracker · ${STATE_LABEL[app.state]}`} size="lg" onClose={onClose} viewKey={view} dirty={changed || view === "edit"}
      headerActions={app.url ? <a href={app.url} target="_blank" rel="noopener noreferrer" className="icon-btn icon-btn-tight" aria-label="Open the posting" title="Open the posting"><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a> : undefined}
      footer={view === "edit"
        ? <SheetFooter primary={{ label: "Save", onClick: saveEdit, busy, busyLabel: "Saving…" }} secondary={{ label: "Cancel", onClick: () => setView("timeline") }} danger={{ label: "Delete", onClick: () => setConfirmDelete(true) }} />
        : view === "report" || view === "kit" || view === "interview"
        ? <SheetFooter primary={{ label: app.tailoredCv ? "Open the tailored CV" : "Tailor my CV", onClick: () => setTailoring(true) }} secondary={{ label: app.report ? "Re-evaluate" : "Evaluate", onClick: () => setEvaluating(true) }} />
        : <SheetFooter primary={{ label: "Save status", onClick: saveStatus, disabled: !changed, busy, busyLabel: "Saving…" }} secondary={{ label: "Edit details", onClick: () => setView("edit") }} />}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <ScoreMark score={app.score} />
          <StatePill state={app.state} />
          <Mono>discovered {fmtDate(app.discoveredAt)}</Mono>
          {app.appliedAt && <Mono>applied {fmtDate(app.appliedAt)}</Mono>}
        </div>
        {(app.triage || app.triageStatus) && (
          <p className="fact flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-jh-ink">First pass{app.triage ? `: ${TRIAGE_LABEL[app.triage.verdict]}${app.triage.score !== null ? ` · ${app.triage.score.toFixed(1)} / 5` : ""}` : ""}</span>
            {app.triage ? <span>{app.triage.reason}{app.triage.override === "priority" ? " (priority company — surfaced regardless of score)" : ""}</span> : app.triageStatus === "pending" || triaging ? <span className="text-jh-mute">running against your Compass…</span> : <span className="text-jh-red">{app.triageError ?? "didn't run"}</span>}
            {app.triage && <Mono>{new Date(app.triage.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</Mono>}
            {app.state === "discovered" && app.triageStatus !== "pending" && <button type="button" onClick={rerunTriage} disabled={triaging} className="quiet">{triaging ? "Running…" : "Run again"}</button>}
          </p>
        )}

        {view !== "edit" && (
          <Segmented items={[{ key: "timeline" as View, label: "Status" }, { key: "report" as View, label: app.report ? "Evaluation" : "Evaluate", icon: FileText }, { key: "kit" as View, label: "Kit", icon: Package }, { key: "interview" as View, label: "Interview", icon: Mic }]} value={view} onChange={setView} fill label="Application views" />
        )}

        {confirmDelete && <ConfirmBand text="Delete this application and its history?" confirmLabel="Delete" cancelLabel="Keep" onConfirm={remove} onCancel={() => setConfirmDelete(false)} busy={busy} />}

        {view === "edit" ? (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void saveEdit(); }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="e-company">Company</label><input id="e-company" className="field h-11 py-0" value={edit.company} onChange={(e) => setEdit({ ...edit, company: e.target.value })} required /></div>
              <div><label className="label" htmlFor="e-role">Role</label><input id="e-role" className="field h-11 py-0" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })} required /></div>
              <div><label className="label" htmlFor="e-industry">Industry</label><input id="e-industry" className="field h-11 py-0" value={edit.industry} onChange={(e) => setEdit({ ...edit, industry: e.target.value })} /></div>
              <div><label className="label" htmlFor="e-source">Source</label><input id="e-source" className="field h-11 py-0" value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} placeholder="Seek · LinkedIn · referral" /></div>
              <div><label className="label" htmlFor="e-score">Score (1–5)</label><input id="e-score" className="field h-11 py-0 font-mono" inputMode="decimal" value={edit.score} onChange={(e) => setEdit({ ...edit, score: e.target.value })} placeholder="4.2" /></div>
              <div><label className="label" htmlFor="e-url">Posting URL</label><input id="e-url" className="field h-11 py-0" value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} /></div>
            </div>
            <div><label className="label" htmlFor="e-notes">Notes</label><textarea id="e-notes" className="field resize-none text-[15px]" rows={4} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
          </form>
        ) : view === "kit" || view === "interview" ? (
          <section className="space-y-3" aria-label={view === "kit" ? "Application kit" : "Interview and offer"}>
            <SectionHeading count={`${(view === "kit" ? KIT : INTERVIEW).filter((k) => app[k.key]).length} of ${(view === "kit" ? KIT : INTERVIEW).length}`}>{view === "kit" ? "Application kit" : "Interview and offer"}</SectionHeading>
            {view === "kit" && !app.report && <p className="fact">Evaluate the posting first — every draft reads the evaluation, and a score under 4.0 is a reason not to draft at all.</p>}
            {view === "interview" && !app.interviewPrep && <p className="text-sm text-jh-mute">Start with the prep; the mock interviewer and the debrief both read it.</p>}
            <ol className="rows">
              {(view === "kit" ? KIT : INTERVIEW).map((k) => {
                const done = !!app[k.key];
                const open = () => (k.key === "tailoredCv" ? setTailoring(true) : k.key === "cvPayload" ? setPdf(true) : setKit(k.key));
                return (
                  <li key={k.key} className="row grid-cols-[minmax(0,1fr)_auto]">
                    <button type="button" onClick={open} className="min-w-0 text-left -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                      <span className="flex items-center gap-2 font-display text-[15px] font-semibold text-jh-ink">{k.label}{done && <Check className="h-4 w-4 text-rb-green-dark" strokeWidth={2} aria-label="drafted" />}</span>
                      <span className="block truncate text-sm text-jh-mute">{done ? "Drafted and saved on this row." : k.body}</span>
                    </button>
                    <button type="button" onClick={open} className={done ? "icon-btn" : "btn-secondary btn-sm"} aria-label={done ? `Open ${k.label}` : undefined}>{done ? <ChevronRight className="h-4 w-4 text-jh-mute-2" aria-hidden /> : "Draft"}</button>
                  </li>
                );
              })}
            </ol>
            <p className="text-xs text-jh-mute">{view === "kit" ? "Everything here is a draft you copy out. Nothing is submitted or sent from JobHackers." : "Drafts and readings for you. The offer walk-through never says whether to sign — that's yours and your lawyer's."}</p>
          </section>
        ) : view === "report" ? (
          app.report ? (
            <div className="space-y-4">
              {app.summary && <p className="text-sm text-jh-mute">{[app.summary.archetype && `archetype ${app.summary.archetype}`, app.summary.seniority, app.summary.remote, app.summary.legitimacy_tier, app.summary.work_auth && `work auth ${app.summary.work_auth.replace(/_/g, " ")}`, app.summary.confidence && `evidence ${app.summary.confidence.toLowerCase()}`, app.summary.positioning_band && app.summary.positioning_band !== "unknown" && `positioning ${app.summary.positioning_band.replace(/_/g, " ")}`, app.summary.via && `via ${app.summary.via}`, app.summary.risk_level && `risk ${app.summary.risk_level.toLowerCase()}`, app.discardReason && DISCARD_REASONS.find((r) => r.id === app.discardReason)?.label].filter(Boolean).join(" · ")}</p>}
              {app.summary?.next_action && <p className="fact"><span className="font-semibold text-jh-ink">Next action:</span> {app.summary.next_action}</p>}
              {app.tailoredCv && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> A tailored CV is saved on this row. <button type="button" onClick={() => setTailoring(true)} className="link text-sm">Open ›</button></p>}
              {stories.length > 0 && <p className="flex flex-wrap items-center gap-2 text-sm text-jh-mute">Block F drafted <Mono className="text-jh-ink">{stories.length}</Mono> STAR+R stor{stories.length === 1 ? "y" : "ies"}. <button type="button" onClick={addStories} className="link text-sm">Add them to your Story Bank ›</button>{storiesNote && <span className="text-rb-green-dark">{storiesNote}</span>}</p>}
              <div className="prose prose-sm max-w-none text-jh-body prose-headings:font-display prose-headings:text-jh-ink prose-strong:text-jh-ink prose-th:text-xs prose-th:uppercase prose-th:tracking-[0.08em] prose-th:text-jh-mute prose-td:text-sm prose-code:text-xs">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{readableReport(app.report)}</ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-md py-6 text-center">
              <p className="font-display font-semibold text-jh-ink">Not evaluated yet</p>
              <p className="mt-1 text-sm text-jh-mute">Paste the posting and it is scored against your Compass and Master CV — gates, archetype, evidence, five dimensions, one number.</p>
              <div className="mt-4 flex justify-center"><button type="button" onClick={() => setEvaluating(true)} className="btn-secondary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Evaluate this posting</button></div>
            </div>
          )
        ) : (
          <>
            <section className="space-y-3" aria-label="Change status">
              <SectionHeading>Status</SectionHeading>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
                <div>
                  <label className="label" htmlFor="st">New status</label>
                  <select id="st" className="field h-11 py-0" value={state} onChange={(e) => setState(e.target.value as ApplicationState)}>
                    {STATE_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.states.map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}</optgroup>)}
                  </select>
                  <p className="mt-1 text-xs text-jh-mute">{STATE_DESCRIPTION[state]}</p>
                </div>
                <div><label className="label" htmlFor="st-at">On</label><input id="st-at" type="date" className="field h-11 py-0" value={at} max={pipeline.today} onChange={(e) => setAt(e.target.value)} /></div>
              </div>
              {isExit(state) && (
                <div>
                  <label className="label" htmlFor="st-reason">Why?</label>
                  <select id="st-reason" className="field h-11 py-0" value={reason} onChange={(e) => setReason(e.target.value as DiscardReason | "")}>
                    <option value="">Not sure yet</option>
                    {DISCARD_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                  <p className="mt-1 text-xs text-jh-mute">{reason ? DISCARD_REASONS.find((r) => r.id === reason)?.when : "Tallied on the Dashboard — the reason that keeps winning is the targeting to change."}</p>
                </div>
              )}
              <div><label className="label" htmlFor="st-note">Note</label><input id="st-note" className="field h-11 py-0" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Recruiter screen booked for Thursday" /></div>
            </section>

            <section className="space-y-3" aria-label="Timeline">
              <SectionHeading count={timeline.length}>Timeline</SectionHeading>
              {timeline.length === 0 ? <p className="text-sm text-jh-mute">No status changes recorded yet.</p> : (
                <ol className="rows">
                  {timeline.map((e) => (
                    <li key={e.id} className="row grid-cols-[5.5rem_minmax(0,1fr)]">
                      <Mono className="pt-1">{fmtDate(e.at)}</Mono>
                      <div className="min-w-0">
                        <p className="text-[15px] text-jh-ink"><span className="text-jh-mute">{e.from ? STATE_LABEL[e.from] : "—"} →</span> <span className="font-display font-semibold">{STATE_LABEL[e.to]}</span></p>
                        {e.note && <p className="text-sm text-jh-mute">{e.note}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {contacts.length > 0 && (
              <section className="space-y-3" aria-label="Contacts">
                <SectionHeading count={contacts.length}>People</SectionHeading>
                <ul className="rows">{contacts.map((c) => <li key={c.id} className="row grid-cols-[minmax(0,1fr)_auto]"><span className="min-w-0"><span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{c.name}</span><span className="block truncate text-sm text-jh-mute">{c.title}</span></span><span className="pill-neutral">{c.type}</span></li>)}</ul>
              </section>
            )}

            {app.notes && <section className="space-y-3"><SectionHeading>Notes</SectionHeading><p className="fact whitespace-pre-wrap">{app.notes}</p></section>}
            {app.state === "hired" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> You landed it.</p>}
          </>
        )}
      </div>
      {evaluating && <EvaluateSheet pipeline={pipeline} existing={app} onClose={() => setEvaluating(false)} onSaved={() => setView("report")} />}
      {tailoring && <TailorSheet app={app} pipeline={pipeline} onClose={() => setTailoring(false)} />}
      {pdf && <PdfSheet app={app} pipeline={pipeline} onClose={() => setPdf(false)} />}
      {kit === "coverLetter" && <CoverSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "answers" && <AnswersSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "email" && <EmailSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "research" && <ResearchSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "interviewPrep" && <InterviewPrepSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "practice" && <PracticeSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "debrief" && <DebriefSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "redFlags" && <RedFlagSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "offerPrep" && <OfferPrepSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
      {kit === "salaryGap" && <SalaryGapSheet app={app} pipeline={pipeline} onClose={() => setKit(null)} />}
    </Sheet>
  );
}

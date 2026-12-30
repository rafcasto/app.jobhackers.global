"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronRight, Download, ExternalLink, FileText, ListChecks, Mic, Package, Pencil, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import MoreMenu from "@/components/shell/MoreMenu";
import EvaluateSheet from "./EvaluateSheet";
import PitchEvaluateSheet from "./PitchEvaluateSheet";
import { isPitch } from "@/lib/pipeline/pitch";
import TailorSheet from "./TailorSheet";
import PdfSheet from "./kit/PdfSheet";
import CoverSheet from "./kit/CoverSheet";
import AnswersSheet from "./kit/AnswersSheet";
import EmailSheet from "./kit/EmailSheet";
import ResearchSheet from "./kit/ResearchSheet";
import InterviewPrepSheet from "./kit/InterviewPrepSheet";
import InterviewPlanSheet from "./kit/InterviewPlanSheet";
import AssessmentsPanel from "./AssessmentsPanel";
import ConfirmAtEmployer from "./ConfirmAtEmployer";
import SponsorCheck from "./SponsorCheck";
import PracticeSheet from "./kit/PracticeSheet";
import DebriefSheet from "./kit/DebriefSheet";
import RedFlagSheet from "./kit/RedFlagSheet";
import OfferPrepSheet from "./kit/OfferPrepSheet";
import SalaryGapSheet from "./kit/SalaryGapSheet";
import { postingContext, type DraftKey } from "./kit/DraftSheet";
import ToolRunner from "./ToolRunner";
import JdUpload from "./JdUpload";
import { TOOLS } from "@/lib/modes/tools";
import { ConfirmBand, Sheet, SheetFooter, SheetInline } from "@/components/tracker/Sheet";
import Segmented from "@/components/shell/Segmented";
import OutcomePanel from "./OutcomePanel";
import { OUTREACH_FIELDS } from "@/lib/pipeline/kit";
import { INTERVIEW, KIT, type KitTool } from "@/lib/pipeline/kitTools";
import { markSkip, skipNote } from "@/lib/pipeline/skip";
import { createDoc, markViewed, mergeDoc, patchDoc, paths, removeDoc, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline, type Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { APPLY_MIN, BAND_LABEL, DISCARD_REASONS, STATE_DESCRIPTION, STATE_GROUPS, STATE_LABEL, TRIAGE_LABEL, bandForScore, isExit, type ApplicationState, type DiscardReason } from "@/lib/pipeline/stages";
import { appHref } from "@/lib/pipeline/routes";
import { appendStories, displayReport, storiesFromReport } from "@/lib/pipeline/evaluation";
import { EmptyState, fmtDate, Mono, Report, SectionHeading, StatePill } from "./shared";
import { fmtReportNum } from "@/lib/pipeline/reportLabel";
import { CompanyEvidence, PrepPack, ScoreLevers, ScoreMethodology } from "./ReportPanels";
import RoleChangeRadar from "./RoleChangeRadar";
import MarketTag from "./MarketTag";
import MarketSwitch from "./MarketSwitch";
import { marketOf } from "@/lib/pipeline/market";
import { STORY_BANK_HREF } from "@/lib/nav";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { effectiveStatus, runBadge } from "@/lib/pipeline/evaluationRunState";
import { BACKGROUND_DRAFTS, draftStatus, isBackgroundDraft } from "@/lib/pipeline/draftRunState";
import { ApplicationComms, ApplicationContacts } from "./ApplicationPeople";
import { RoleWord as Word } from "@/components/pipeline/Words";

type Section = "status" | "evaluation" | "kit" | "interview";
type Tool = KitTool;

// One application, one page. The overview sections (status, the evaluation, the kit, the interview suite) sit
// beside a section list; every long task — evaluating, tailoring the CV, each draft — opens IN the page's work
// column as a panel with its own sticky actions (the same sheets, rendered inline), never as a window over a window.
// Windows are kept for the short tasks only. The URL says where you are, so Back, refresh and links all work.
export default function ApplicationPage({ id, view }: { id: string; view: string[] }) {
  const pipeline = usePipeline();
  const app = pipeline.applications.find((a) => a.id === id) ?? null;

  if (!app) {
    return (
      <div className="space-y-6">
        <Crumbs />
        {pipeline.loading ? <p className="text-jh-mute animate-pulse"><Word k="role.loading" /></p> : (
          <div className="card p-6"><EmptyState title={<Word k="role.this-application-isnt-on-your-tracker" />} body={<Word k="role.it-may-have-been-deleted-or" />} action={<Link href="/pipeline" className="btn-secondary btn-sm"><Word k="role.back-to-pipeline" /></Link>} /></div>
        )}
      </div>
    );
  }
  return <Workspace key={app.id} app={app} pipeline={pipeline} view={view} />;
}

function Crumbs({ app }: { app?: Application }) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm text-jh-mute">
      <Link href="/pipeline" className="quiet"><Word k="role.pipeline" /></Link>
      {app && <><ChevronRight className="h-3.5 w-3.5 shrink-0 text-jh-mute-2" aria-hidden /><span className="truncate">{app.company}</span></>}
    </nav>
  );
}

function Workspace({ app, pipeline, view }: { app: Application; pipeline: Pipeline; view: string[] }) {
  const router = useRouter();
  // ?auto=1: career-ops' auto-pipeline handed over from a just-saved evaluation — the CV PDF tool builds by itself.
  const autoStart = useSearchParams().get("auto") === "1";
  const uid = pipeline.uid!;
  const [section, sub] = [(["status", "evaluation", "kit", "interview", "edit"].includes(view[0] ?? "") ? view[0] : "status") as Section | "edit", view[1] ?? null];
  const go = (...rest: string[]) => router.push(appHref(app.id, ...rest));
  const tool = section === "kit" ? KIT.find((t) => t.slug === sub) : section === "interview" ? INTERVIEW.find((t) => t.slug === sub) : undefined;
  const running = section === "edit" || !!tool || (section === "evaluation" && sub === "run");
  const [skipping, setSkipping] = useState(false);

  // Viewed: the Evaluation section open on a finished run is the member opening that result — it leaves the bell, on
  // every device (lib/pipeline/evaluationRunState.ts). The draft sheets do the same for their own runs.
  const evalRun = app.evaluationRun, evalRunId = evalRun?.id, evalRunStatus = evalRun?.status, evalViewed = !!evalRun?.viewedAt;
  useEffect(() => {
    if (section !== "evaluation" || !evalRun || evalViewed || effectiveStatus(evalRun) === "running") return;
    void markViewed(paths.application(uid, app.id), "evaluationRun.viewedAt").catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the run by its id and status, not the object the snapshot rebuilds
  }, [section, uid, app.id, evalRunId, evalRunStatus, evalViewed]);

  // The one primary action on the page: the next step for this row. Hidden while a task is open — that task's own footer is the primary then.
  const scoreTxt = typeof app.score === "number" ? app.score.toFixed(1) : "—";
  const next = !app.report
    ? { title: "Evaluate this role", why: "Score the posting against your profile and CV before you spend time on it.", label: "Evaluate", icon: Sparkles, onClick: () => go("evaluation", "run") }
    : typeof app.score === "number" && app.score >= APPLY_MIN
    ? { title: app.tailoredCv ? "Open your tailored CV" : "Tailor your CV for this role", why: `Scored ${scoreTxt}, above your ${APPLY_MIN.toFixed(1)} apply line.${app.tailoredCv ? " Then work through the Application kit." : ""}`, label: app.tailoredCv ? "Open the tailored CV" : "Tailor my CV", icon: FileText, onClick: () => go("kit", "tailored-cv") }
    : !isExit(app.state)
    ? { title: "Skip this one?", why: `Scored ${scoreTxt}, under your ${APPLY_MIN.toFixed(1)} apply line. You can change the status later.`, label: "Mark as Skip", icon: null, onClick: () => setSkipping(true) }
    : null;
  async function skip() {
    await markSkip(uid, app, pipeline.today, skipNote(app.score));
    setSkipping(false);
  }

  const kitDone = KIT.filter((k) => app[k.key]).length, interviewDone = INTERVIEW.filter((k) => app[k.key]).length;
  const nav: { key: Section; label: string; icon: typeof FileText; meta?: string; tools?: Tool[] }[] = [
    { key: "status", label: "Status", icon: ListChecks },
    { key: "evaluation", label: app.report ? "Evaluation" : "Evaluate", icon: FileText, meta: typeof app.score === "number" ? app.score.toFixed(1) : undefined },
    { key: "kit", label: "Application kit", icon: Package, meta: `${kitDone}/${KIT.length}`, tools: KIT },
    { key: "interview", label: "Interview", icon: Mic, meta: `${interviewDone}/${INTERVIEW.length}`, tools: INTERVIEW },
  ];
  const activeSection: Section = section === "edit" ? "status" : section;
  const band = bandForScore(app.score);

  return (
    <div className="space-y-6">
      <Crumbs app={app} />

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-5">
          {/* The score is the one large thing — the rest of the header is small and grey. */}
          <div className="shrink-0 text-center">
            <p className={`font-mono text-4xl font-semibold leading-none tabular-nums ${typeof app.score === "number" && app.score >= APPLY_MIN ? "text-jh-ink" : "text-jh-mute"}`}>{typeof app.score === "number" ? app.score.toFixed(1) : "—"}</p>
            <p className="mt-1.5 text-xs text-jh-mute">{band ? BAND_LABEL[band] : <Word k="role.not-scored" />}</p>
          </div>
          <div className="min-w-0">
            <h1 className="flex items-center gap-3 text-2xl leading-tight md:text-3xl"><CompanyLogo name={app.company} size={28} />{app.company}</h1>
            <p className="mt-1 text-base text-jh-body">{app.role}</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-jh-mute">
              {typeof app.reportNum === "number" && <Mono title="Report number">{fmtReportNum(app.reportNum)}</Mono>}
              <StatePill state={app.state} />
              <span><Word k="role.discovered" v={{ date: fmtDate(app.discoveredAt) }} /></span>
              {app.appliedAt && <span><Word k="role.applied" v={{ date: fmtDate(app.appliedAt) }} /></span>}
              {app.url && <a href={app.url} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1"><Word k="role.posting" />{" "}<ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></a>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <MarketTag app={app} />
              <MarketSwitch value={marketOf(app)} onChange={(m) => { if (m !== marketOf(app)) void patchDoc(paths.application(uid, app.id), { market: m }); }} />
            </div>
          </div>
        </div>
        <div className="shrink-0 self-start sm:self-end">
          <MoreMenu iconOnly label={`More for ${app.company}`} items={[
            { key: "edit", label: "Edit details", icon: Pencil, onSelect: () => go("edit") },
            ...(app.report ? [{ key: "re", label: "Re-evaluate", icon: RefreshCw, onSelect: () => go("evaluation", "run") }] : []),
            { key: "delete", label: "Delete", icon: Trash2, tone: "danger" as const, onSelect: () => go("edit", "delete") },
          ]} />
        </div>
      </header>

      {/* The one primary action on the page, in its own card: what's next, why, one button. */}
      {next && !running && (
        <section aria-label="Next step" className="flex flex-col gap-4 rounded-md bg-jh-ink p-5 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-display text-xs font-semibold uppercase tracking-[0.08em] text-jh-mute-2"><Word k="role.next-step" /></p>
            <h2 className="mt-1 text-lg leading-tight text-white">{next.title}</h2>
            <p className="mt-1 text-sm text-white/75">{next.why}</p>
          </div>
          <button type="button" onClick={next.onClick} className="btn-primary shrink-0">
            {next.icon && <next.icon className="h-4 w-4" strokeWidth={1.5} aria-hidden />} {next.label}
          </button>
        </section>
      )}

      {skipping && <ConfirmBand text={`Mark ${app.company} as Skip? It scored under ${APPLY_MIN.toFixed(1)}. You can change the status later.`} confirmLabel="Mark as Skip" cancelLabel="Keep it" onConfirm={skip} onCancel={() => setSkipping(false)} />}

      <FirstPass app={app} pipeline={pipeline} />

      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        {/* Section list: a column on desktop (the active section's tools under it), a segmented row on a phone. */}
        <nav aria-label="Application sections" className="hidden lg:block">
          <ul className="sticky top-6 space-y-1">
            {nav.map((n) => {
              const active = n.key === activeSection;
              return (
                <li key={n.key}>
                  <Link href={appHref(app.id, ...(n.key === "status" ? [] : [n.key]))} aria-current={active && !sub ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-sm px-3 py-2 font-display text-sm font-semibold transition-colors duration-200 ease-out ${active ? "bg-jh-mist text-jh-ink" : "text-jh-mute hover:bg-jh-mist/60 hover:text-jh-ink"}`}>
                    <n.icon className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    <span className="flex-1">{n.label}</span>
                    {n.meta && <span className="font-mono text-xs font-normal tabular-nums text-jh-mute">{n.meta}</span>}
                  </Link>
                  {active && n.tools && (
                    <ul className="mb-2 mt-1 space-y-0.5 border-l border-jh-line pl-3 ml-5">
                      {n.tools.map((t) => (
                        <li key={t.slug}>
                          <Link href={appHref(app.id, n.key, t.slug)} aria-current={sub === t.slug ? "page" : undefined}
                            className={`flex items-center justify-between gap-2 rounded-xs px-2 py-1.5 text-sm transition-colors duration-200 ease-out ${sub === t.slug ? "bg-jh-mist font-medium text-jh-ink" : "text-jh-mute hover:text-jh-ink"}`}>
                            <span className="truncate">{t.label}</span>
                            {app[t.key] && <Check className="h-3.5 w-3.5 shrink-0 text-rb-green-dark" strokeWidth={2} aria-label="drafted" />}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="lg:hidden">
          <Segmented items={nav.map((n) => ({ key: n.key, label: n.label }))} value={activeSection} onChange={(k) => go(...(k === "status" ? [] : [k]))} fill label="Application sections" />
        </div>

        <div className="min-w-0">
          <SheetInline>
            {section === "edit" ? <EditPanel key={sub ?? "edit"} app={app} pipeline={pipeline} onDone={() => go()} onDeleted={() => router.push("/pipeline")} askDelete={sub === "delete"} />
              : section === "status" ? <StatusPanel app={app} pipeline={pipeline} onEdit={() => go("edit")} />
              : section === "evaluation" ? (sub === "run"
                ? isPitch(app) ? <PitchEvaluateSheet pipeline={pipeline} app={app} onClose={() => go("evaluation")} onSaved={() => go("evaluation")} />
                : <EvaluateSheet pipeline={pipeline} existing={app} onClose={() => go("evaluation")} onSaved={(id, next) => (next?.autoPdf ? router.push(`${appHref(id, "kit", "cv-pdf")}?auto=1`) : go("evaluation"))} />
                : <EvaluationPanel app={app} pipeline={pipeline} onRun={() => go("evaluation", "run")} />)
              : tool ? <ToolSheet tool={tool.key} app={app} pipeline={pipeline} onClose={() => go(section)} autoStart={autoStart} />
              : <ToolList section={section} app={app} pipeline={pipeline} onOpen={(slug) => go(section, slug)} />}
          </SheetInline>
        </div>
      </div>
    </div>
  );
}

/** An overview panel: the same white card and header as an inline sheet, without a close button or a sticky footer. */
function Panel({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card px-5 sm:px-8" aria-label={title}>
      <header className="flex flex-col gap-3 border-b border-jh-line pb-5 pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl leading-tight md:text-2xl">{title}</h2>
          {description && <p className="mt-2 max-w-prose text-sm leading-relaxed text-jh-mute">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      <div className="space-y-8 py-6">{children}</div>
    </section>
  );
}

function FirstPass({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const [triaging, setTriaging] = useState(false);
  // A row added by hand never had a first pass: offer it once the row has something to read (the posting, or a URL).
  const readable = (app.jd ?? "").trim().length >= 200 || !!app.url?.trim();
  if (!app.triage && !app.triageStatus) {
    if (!readable || !["discovered", "evaluated"].includes(app.state) || app.report) return null;
    return (
      <p className="fact flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-jh-ink"><Word k="role.quick-score" /></span>
        <span className="text-jh-mute">{triaging ? <Word k="role.running-against-your-profile" /> : <Word k="role.not-run-yet-a-quick-first" />}</span>
        <button type="button" onClick={rerunTriage} disabled={triaging} className="quiet">{triaging ? <Word k="role.running" /> : <Word k="role.run-quick-score" />}</button>
      </p>
    );
  }
  /** career-ops' triage, again — after the posting text changed, or because it never ran. */
  async function rerunTriage() {
    if (!pipeline.user || !pipeline.uid) return;
    setTriaging(true);
    try {
      const token = await pipeline.user.getIdToken();
      const res = await fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [app.id], force: true }) });
      if (!res.ok) throw new Error((await res.text()) || `Quick score answered ${res.status}.`);
    } catch (e) { await patchDoc(paths.application(pipeline.uid, app.id), { triageStatus: "error", triageError: e instanceof Error ? e.message : "didn't run" }); }
    finally { setTriaging(false); }
  }
  return (
    <p className="fact flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-semibold text-jh-ink"><Word k="role.quick-score" />{app.triage ? `: ${TRIAGE_LABEL[app.triage.verdict]}${app.triage.score !== null ? ` · ${app.triage.score.toFixed(1)} / 5` : ""}` : ""}</span>
      {app.triage ? <span>{app.triage.reason}{app.triage.override === "priority" ? <>{" "}<Word k="role.priority-company-surfaced-regardless-of-score" /></> : ""}</span> : app.triageStatus === "pending" || triaging ? <span className="text-jh-mute"><Word k="role.running-against-your-profile" /></span> : <span className="text-jh-red">{app.triageError ?? <Word k="role.didnt-run" />}</span>}
      {app.triage && <Mono>{new Date(app.triage.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</Mono>}
      {(app.state === "discovered" || app.state === "evaluated") && app.triageStatus !== "pending" && <button type="button" onClick={rerunTriage} disabled={triaging} className="quiet">{triaging ? <Word k="role.running" /> : <Word k="role.run-again" />}</button>}
    </p>
  );
}

// The status section: a status change appends a ledger line (never edits one), the timeline is that ledger.
function StatusPanel({ app, pipeline, onEdit }: { app: Application; pipeline: Pipeline; onEdit: () => void }) {
  const uid = pipeline.uid!;
  const [state, setState] = useState<ApplicationState>(app.state);
  const [at, setAt] = useState(pipeline.today);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState<DiscardReason | "">(app.discardReason ?? "");
  const [busy, setBusy] = useState(false);
  const changed = state !== app.state;
  const timeline = useMemo(() => pipeline.events.filter((e) => e.applicationId === app.id).sort((a, b) => b.at.localeCompare(a.at) || (b.createdAt ?? 0) - (a.createdAt ?? 0)), [pipeline.events, app.id]);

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

  return (
    <Panel title="Status" actions={<button type="button" onClick={onEdit} className="btn-secondary btn-sm"><Word k="role.edit-details" /></button>}>
      <form className="space-y-4" aria-label="Change status" onSubmit={(e) => { e.preventDefault(); void saveStatus(); }}>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div>
            <label className="label" htmlFor="st"><Word k="role.new-status" /></label>
            <select id="st" className="field h-11 py-0" value={state} onChange={(e) => setState(e.target.value as ApplicationState)}>
              {STATE_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.states.map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}</optgroup>)}
            </select>
            <p className="mt-1 text-xs text-jh-mute">{STATE_DESCRIPTION[state]}</p>
          </div>
          <div><label className="label" htmlFor="st-at"><Word k="role.on" /></label><input id="st-at" type="date" className="field h-11 py-0" value={at} max={pipeline.today} onChange={(e) => setAt(e.target.value)} /></div>
        </div>
        {isExit(state) && (
          <div>
            <label className="label" htmlFor="st-reason"><Word k="role.why" /></label>
            <select id="st-reason" className="field h-11 py-0" value={reason} onChange={(e) => setReason(e.target.value as DiscardReason | "")}>
              <option value=""><Word k="role.not-sure-yet" /></option>
              {DISCARD_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-jh-mute">{reason ? DISCARD_REASONS.find((r) => r.id === reason)?.when : <Word k="role.tallied-on-the-dashboard-the-reason" />}</p>
          </div>
        )}
        <div><label className="label" htmlFor="st-note"><Word k="role.note" /></label><input id="st-note" className="field h-11 py-0" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Recruiter screen booked for Thursday" /></div>
        <div className="flex justify-end"><button type="submit" disabled={!changed || busy} className="btn-secondary btn-sm">{busy ? <Word k="role.saving" /> : <Word k="role.save-status" />}</button></div>
      </form>

      {!["discovered", "evaluated", "speculative", "skip"].includes(app.state) && <OutcomePanel app={app} pipeline={pipeline} />}

      <section className="space-y-3" aria-label="Timeline">
        <SectionHeading count={timeline.length}><Word k="role.timeline" /></SectionHeading>
        {timeline.length === 0 ? <p className="text-sm text-jh-mute"><Word k="role.no-status-changes-recorded-yet" /></p> : (
          <ol className="rows">
            {timeline.map((e) => (
              <li key={e.id} className="row grid-cols-[5.5rem_minmax(0,1fr)]">
                <Mono className="pt-1">{fmtDate(e.at)}</Mono>
                <div className="min-w-0">
                  <p className="text-ui text-jh-ink"><span className="text-jh-mute">{e.from ? STATE_LABEL[e.from] : "—"} →</span> <span className="font-display font-semibold">{STATE_LABEL[e.to]}</span></p>
                  {e.note && <p className="text-sm text-jh-mute">{e.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <ApplicationContacts app={app} pipeline={pipeline} />
      <ApplicationComms app={app} pipeline={pipeline} />

      {app.url && (app.state === "discovered" || app.state === "evaluated") && <section className="space-y-3"><SectionHeading><Word k="role.the-posting" /></SectionHeading><ConfirmAtEmployer app={app} pipeline={pipeline} /><SponsorCheck app={app} pipeline={pipeline} /></section>}
      {app.notes && <section className="space-y-3"><SectionHeading><Word k="role.notes" /></SectionHeading><p className="fact whitespace-pre-wrap">{app.notes}</p></section>}
      {app.state === "hired" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}<Word k="role.you-landed-it" /></p>}
    </Panel>
  );
}

// The row's facts. Uses the inline sheet for its sticky Save / Cancel / Delete footer; the destructive confirm is a band, not a modal.
function EditPanel({ app, pipeline, onDone, onDeleted, askDelete = false }: { app: Application; pipeline: Pipeline; onDone: () => void; onDeleted: () => void; askDelete?: boolean }) {
  const uid = pipeline.uid!;
  const [edit, setEdit] = useState({ company: app.company, role: app.role, url: app.url ?? "", industry: app.industry ?? "", source: app.source ?? "", score: app.score?.toString() ?? "", notes: app.notes ?? "", jd: app.jd ?? "" });
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(askDelete);
  async function saveEdit() {
    setBusy(true);
    try {
      const score = edit.score.trim() === "" ? null : Math.max(0, Math.min(5, Number(edit.score)));
      const jd = edit.jd.trim();
      // A new posting text means the first pass read the old one (or none): run it again on what is there now.
      const retriage = jd !== (app.jd ?? "").trim() && jd.length >= 200 && !app.report;
      await patchDoc(paths.application(uid, app.id), { company: edit.company.trim(), role: edit.role.trim(), url: edit.url.trim(), industry: edit.industry.trim(), source: edit.source.trim(), score: Number.isFinite(score as number) ? score : null, notes: edit.notes, jd, ...(retriage ? { triageStatus: "pending", triageError: null } : {}) });
      if (retriage && pipeline.user) void pipeline.user.getIdToken().then((token) => fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [app.id], force: true }) })).catch(() => { /* shown on the row */ });
      onDone();
    } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try { await removeDoc(paths.application(uid, app.id)); onDeleted(); } finally { setBusy(false); }
  }
  return (
    <Sheet title={<Word k="role.edit-details" />} onClose={onDone} footer={<SheetFooter primary={{ label: <Word k="role.save" />, form: "app-edit", busy, busyLabel: <Word k="role.saving" /> }} secondary={{ label: <Word k="role.cancel" />, onClick: onDone }} danger={{ label: <Word k="role.delete" />, onClick: () => setConfirmDelete(true) }} />}>
      <div className="space-y-4">
        {confirmDelete && <ConfirmBand text="Delete this application and its history?" confirmLabel="Delete" cancelLabel="Keep" onConfirm={remove} onCancel={() => setConfirmDelete(false)} busy={busy} />}
        <form id="app-edit" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void saveEdit(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="e-company"><Word k="role.company" /></label><input id="e-company" className="field h-11 py-0" value={edit.company} onChange={(e) => setEdit({ ...edit, company: e.target.value })} required /></div>
            <div><label className="label" htmlFor="e-role"><Word k="role.role" /></label><input id="e-role" className="field h-11 py-0" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })} required /></div>
            <div><label className="label" htmlFor="e-industry"><Word k="role.industry" /></label><input id="e-industry" className="field h-11 py-0" value={edit.industry} onChange={(e) => setEdit({ ...edit, industry: e.target.value })} /></div>
            <div><label className="label" htmlFor="e-source"><Word k="role.source" /></label><input id="e-source" className="field h-11 py-0" value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} placeholder="Seek · LinkedIn · referral" /></div>
            <div><label className="label" htmlFor="e-score"><Word k="role.score-1-5" /></label><input id="e-score" className="field h-11 py-0 font-mono" inputMode="decimal" value={edit.score} onChange={(e) => setEdit({ ...edit, score: e.target.value })} placeholder="4.2" /></div>
            <div><label className="label" htmlFor="e-url"><Word k="role.posting-url" /></label><input id="e-url" className="field h-11 py-0" value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} /></div>
          </div>
          <div>
            <label className="label" htmlFor="e-jd"><Word k="role.the-posting" /></label>
            <div className="mb-2"><JdUpload user={pipeline.user} onText={(text) => setEdit((cur) => ({ ...cur, jd: text }))} disabled={busy} /></div>
            <textarea id="e-jd" className="field resize-none text-ui" rows={8} value={edit.jd} onChange={(e) => setEdit({ ...edit, jd: e.target.value })} placeholder="No URL? Upload the job description, or paste it here. The quick score and Evaluate read it." />
          </div>
          <div><label className="label" htmlFor="e-notes"><Word k="role.notes" /></label><textarea id="e-notes" className="field resize-none text-ui" rows={4} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
        </form>
      </div>
    </Sheet>
  );
}

function EvaluationPanel({ app, pipeline, onRun }: { app: Application; pipeline: Pipeline; onRun: () => void }) {
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const stories = useMemo(() => (app.report ? storiesFromReport(app.report) : []), [app.report]);
  const [storiesNote, setStoriesNote] = useState<string | null>(null);
  /** Block F's stories into the Story bank — what career-ops appends to story-bank.md; here, on the member's click, titles already there skipped. */
  async function addStories() {
    if (!pipeline.uid) return;
    const r = appendStories(workbook?.["story-bank"]?.stories ?? "", stories);
    await mergeDoc(paths.workbook(pipeline.uid), { "story-bank": { stories: r.text } });
    setStoriesNote(r.added ? `${r.added} stor${r.added === 1 ? "y" : "ies"} added to your Story bank.` : "Every story is already in your Story bank.");
  }
  // A server evaluation still out on this row: say so and open it — the sheet picks the run up where it is.
  const run = runBadge(app.evaluationRun);
  if (run && !(run === "Evaluation failed" && app.report)) {
    return (
      <Panel title="Evaluate">
        <p className="fact"><span className="font-semibold text-jh-ink">{run}</span> {run === "Evaluating…" ? <Word k="role.it-runs-on-our-server-this" /> : run === "Needs your answer" ? <Word k="role.the-evaluation-stopped-at-a-question" /> : run === "Report to review" ? <Word k="role.the-report-is-missing-part-of" /> : <Word k="role.the-last-run-didnt-finish" />}</p>
        <button type="button" onClick={onRun} className="btn-secondary btn-sm mt-3"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {run === "Evaluating…" ? <Word k="role.watch-it-run" /> : <Word k="role.open-the-evaluation" />}</button>
      </Panel>
    );
  }
  if (!app.report) {
    return (
      <Panel title="Evaluate">
        <EmptyState title={<Word k="role.not-evaluated-yet" />} body={<Word k="role.the-posting-is-scored-against-your" />} action={<button type="button" onClick={onRun} className="btn-secondary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="role.evaluate-this-posting" /></button>} />
      </Panel>
    );
  }
  const s = app.summary;
  const details = s ? [s.archetype && `archetype ${s.archetype}`, s.seniority, s.remote, s.legitimacy_tier, s.work_auth && `work auth ${s.work_auth.replace(/_/g, " ")}`, s.confidence && `evidence ${s.confidence.toLowerCase()}`, s.positioning_band && s.positioning_band !== "unknown" && `positioning ${s.positioning_band.replace(/_/g, " ")}`, s.via && `via ${s.via}`, s.risk_level && `risk ${s.risk_level.toLowerCase()}`, app.discardReason && DISCARD_REASONS.find((r) => r.id === app.discardReason)?.label].filter(Boolean).join(" · ") : "";
  return (
    <Panel title="Evaluation" description={details || undefined} actions={<div className="flex flex-wrap gap-2"><Link href={`/print/${app.id}?doc=report`} target="_blank" className="btn-secondary btn-sm"><Download className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="role.download-pdf" /></Link><button type="button" onClick={onRun} className="btn-secondary btn-sm"><Word k="role.re-evaluate" /></button></div>}>
      {(s?.next_action || stories.length > 0) && (
        <div className="space-y-3">
          {s?.next_action && <p className="fact"><span className="font-semibold text-jh-ink"><Word k="role.next-action" /></span> {s.next_action}</p>}
          {stories.length > 0 && <p className="flex flex-wrap items-center gap-2 text-sm text-jh-mute"><Word k="role.block-f-drafted" />{" "}<Mono className="text-jh-ink">{stories.length}</Mono> STAR+R stor{stories.length === 1 ? "y" : "ies"}. <button type="button" onClick={addStories} className="link text-sm"><Word k="role.add-them-to-your-story-bank" /></button>{storiesNote && <span className="text-rb-green-dark">{storiesNote}</span>}</p>}
        </div>
      )}
      <RoleChangeRadar id={app.id} company={app.company} role={app.role} user={pipeline.user ?? null} />
      <ScoreLevers report={app.report} />
      <Report markdown={displayReport(app.report)} />
      <PrepPack report={app.report} company={app.company} />
      <CompanyEvidence uid={pipeline.uid} company={app.company} applications={pipeline.applications} touches={pipeline.touches} today={pipeline.today} />
      <ScoreMethodology />
    </Panel>
  );
}

function ToolList({ section, app, pipeline, onOpen }: { section: "kit" | "interview"; app: Application; pipeline: Pipeline; onOpen: (slug: string) => void }) {
  const tools = section === "kit" ? KIT : INTERVIEW;
  const done = tools.filter((k) => app[k.key]).length;
  return (
    <Panel title={section === "kit" ? "Application kit" : "Interview and offer"} description={section === "kit" ? "Everything here is a draft you copy out. Nothing is submitted or sent from JobHackers." : "Drafts and readings for you. The offer walk-through never says whether to sign — that's yours and your lawyer's."}
      actions={<Mono><Word k="role.of-drafted" v={{ done: String(done), count: String(tools.length) }} /></Mono>}>
      {section === "kit" && !app.report && <p className="fact"><Word k="role.evaluate-the-posting-first-every-draft" v={{ list: APPLY_MIN.toFixed(1) }} /></p>}
      {section === "interview" && !app.interviewPrep && <p className="text-sm text-jh-mute"><Word k="role.start-with-the-prep-the-mock" /></p>}
      {section === "interview" && <StoryBankCard app={app} pipeline={pipeline} />}
      {section === "kit" && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="font-display text-ui font-semibold text-jh-ink"><Word k="role.apply-checklist" /></p>
            <p className="text-sm text-jh-mute"><Word k="role.the-posting-your-cv-and-cover" /></p>
          </div>
          <Link href={appHref(app.id, "apply")} className="btn-secondary btn-sm"><Word k="role.open-checklist" /></Link>
        </div>
      )}
      <ol className="rows" aria-label={section === "kit" ? "Application kit tools" : "Interview tools"}>
        {tools.map((k) => {
          const isDone = !!app[k.key];
          const out = isBackgroundDraft(k.key) && draftStatus(app.draftRuns?.[k.key]) === "running" ? BACKGROUND_DRAFTS[k.key].running : null;
          return (
            <li key={k.key}>
              <button type="button" onClick={() => onOpen(k.slug)} className="row w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start text-left -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                <CheckMark state={isDone ? "done" : "todo"} />
                <span className="min-w-0">
                  <span className="block font-display text-ui font-semibold text-jh-ink">{k.label}</span>
                  <span className="block text-sm text-jh-mute">{k.body}{out ? <span className="text-jh-ink"> · {out}</span> : isDone && <span className="text-rb-green-dark">{" "}<Word k="role.drafted" /></span>}</span>
                </span>
                {isDone ? <ChevronRight className="mt-1 h-4 w-4 text-jh-mute-2" aria-hidden /> : <span className="btn-secondary btn-sm"><Word k="role.draft" /></span>}
              </button>
            </li>
          );
        })}
      </ol>
      {section === "kit" && app.outreach && Object.values(app.outreach).some((v) => v?.trim()) && (
        <details className="rounded-sm border border-jh-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-jh-ink"><Word k="role.outreach-messages" />{" "}<span className="font-normal text-jh-mute"><Word k="role.from-the-new-application-kit" /></span></summary>
          <dl className="mt-3 space-y-3">
            {OUTREACH_FIELDS.filter((f) => app.outreach?.[f.key]?.trim()).map((f) => (
              <div key={f.key}><dt className="section-label">{f.label}</dt><dd className="whitespace-pre-wrap text-jh-body">{app.outreach![f.key]}</dd></div>
            ))}
          </dl>
        </details>
      )}
      {section === "kit" && <AppTools app={app} pipeline={pipeline} />}
      {section === "kit" && <p className="text-sm text-jh-mute"><Word k="role.need-latex" />{" "}<Link href={appHref(app.id, "latex")} className="link text-sm"><Word k="role.export-your-cv-for-overleaf" /></Link>{" "}<Word k="role.a-tex-file-from-your-cv" /></p>}
      {section === "interview" && <AssessmentsPanel app={app} pipeline={pipeline} />}
    </Panel>
  );
}

/** The Story bank, from the Interview section. One bank for every application: interview prep maps this role's questions
 *  onto it, the debrief adds the stories you told, and the evaluation's Block F drafts role-specific ones you can add. */
function StoryBankCard({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const count = (workbook?.["story-bank"]?.stories ?? "").split(/\n\s*\n/).filter((b) => b.trim()).length;
  const from = encodeURIComponent(appHref(app.id, "interview"));
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="font-display text-ui font-semibold text-jh-ink"><Word k="role.story-bank" />{" "}<Mono className="ml-1">{count} stor{count === 1 ? "y" : "ies"}</Mono></p>
        <p className="text-sm text-jh-mute"><Word k="role.your-star-r-stories-interview-prep" />{" "}{app.company || <Word k="role.this-role" />}<Word k="role.the-same-bank-serves-every-application" /></p>
      </div>
      <Link href={`${STORY_BANK_HREF}?from=${from}`} className="btn-secondary btn-sm"><Word k="role.open-story-bank" /></Link>
    </div>
  );
}

function ToolSheet({ tool, app, pipeline, onClose, autoStart = false }: { tool: DraftKey; app: Application; pipeline: Pipeline; onClose: () => void; autoStart?: boolean }) {
  const props = { app, pipeline, onClose };
  switch (tool) {
    case "tailoredCv": return <TailorSheet {...props} />;
    case "cvPayload": return <PdfSheet {...props} autoStart={autoStart} />;
    case "coverLetter": return <CoverSheet {...props} />;
    case "answers": return <AnswersSheet {...props} />;
    case "email": return <EmailSheet {...props} />;
    case "research": return <ResearchSheet {...props} />;
    case "interviewPrep": return <InterviewPrepSheet {...props} />;
    case "interviewPlan": return <InterviewPlanSheet {...props} />;
    case "practice": return <PracticeSheet {...props} />;
    case "debrief": return <DebriefSheet {...props} />;
    case "redFlags": return <RedFlagSheet {...props} />;
    case "offerPrep": return <OfferPrepSheet {...props} />;
    case "salaryGap": return <SalaryGapSheet {...props} />;
    default: return null;
  }
}

/** career-ops' application-scoped tools (ideas, hm-audit, ats) on the Kit section; each answer is saved on the row. */
function AppTools({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const tools = TOOLS.filter((t) => t.scope === "application");
  const cv = app.tailoredCv ? `\nThe tailored CV (Markdown):\n\n${app.tailoredCv.slice(0, 14_000)}` : app.cvPayload ? `\nThe tailored CV (the PDF payload, JSON):\n\n${app.cvPayload.slice(0, 14_000)}` : "\nNo tailored CV on this row yet.";
  const ask = (id: string) => () => [postingContext(app), id === "ideas" ? "" : cv].join("\n");
  return (
    <section className="space-y-3" aria-labelledby="check-before-send">
      <SectionHeading count={tools.length}><span id="check-before-send"><Word k="role.check-before-you-send" /></span></SectionHeading>
      <ol className="rows">
        {tools.map((t) => (
          <li key={t.id} className="space-y-2 py-3">
            <p className="flex items-start gap-3 text-sm"><CheckMark state={app.toolOutputs?.[t.id]?.text ? "done" : "todo"} /><span><span className="font-display text-ui font-semibold text-jh-ink">{t.label}</span> <span className="block text-jh-mute">{t.description}</span></span></p>
            {t.id !== "ideas" && !app.tailoredCv && !app.cvPayload ? <p className="text-xs text-jh-mute"><Word k="role.draft-the-tailored-cv-or-the" /></p> : (
              <ToolRunner tool={t} user={pipeline.user ?? null} workbook={workbook ?? null} buildAsk={ask(t.id)} saved={app.toolOutputs?.[t.id]?.text}
                onDone={(text) => { if (pipeline.uid) void patchDoc(paths.application(pipeline.uid, app.id), { [`toolOutputs.${t.id}`]: { text, at: pipeline.today } }); }} />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** ✓ done · ◐ started · ○ to do — the design system's state marks, with a text label for screen readers. */
function CheckMark({ state }: { state: "done" | "half" | "todo" }) {
  const label = state === "done" ? "Done" : state === "half" ? "Started" : "To do";
  return (
    <span role="img" aria-label={label} className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-pill border ${state === "done" ? "border-rb-green-dark bg-rb-green-dark text-white" : state === "half" ? "border-rb-green-dark bg-rb-green-soft" : "border-jh-line-2 bg-white"}`}>
      {state === "done" && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
    </span>
  );
}

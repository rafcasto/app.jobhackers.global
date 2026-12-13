"use client";

import { announceEvaluation } from "@/lib/pipeline/firstScore";
import { useMemo, useState } from "react";
import { Check, Globe } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { runMode } from "@/lib/modes/client";
import { displayReport, finishReport, homeLocationOf, hasReport, parseMachineSummary, parseNeedsConfirmation, parseStopNote, priorContactLines, reportDrift, summaryForRow, type MachineSummary, type NeedsConfirmation } from "@/lib/pipeline/evaluation";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { bandForScore, BAND_LABEL, STATE_LABEL } from "@/lib/pipeline/stages";
import type { PostingFetch } from "@/app/api/posting/route";
import { evaluationAsk, priorRows, type GateAnswers } from "@/lib/pipeline/evaluateRun";
import { ensureReportNum } from "@/lib/pipeline/reportNum";
import { ESSENTIALS, FULL, OPTIONS, isFull, useEvaluationScope } from "@/lib/pipeline/evaluationScope";
import { fmtDate, Mono, Report, ScoreMark } from "./shared";
import JdUpload from "./JdUpload";

type Phase = "input" | "running" | "gate" | "done";

// "Evaluate a posting" — career-ops' oferta, as a sheet: a URL is fetched and checked for liveness (fetch-jd +
// check-liveness), or the posting is pasted; the evaluate mode runs the gates, then A–H against THIS member's profile,
// CV and Story bank; the app appends what upstream's scripts append (role clarity, keyword coverage, the
// archived JD); the Machine Summary becomes the tracker row. A gate that stops the run asks the member, as upstream's
// interactive session does. A clean verdict is saved as soon as it is in; a gate or a report off career-ops' format waits for
// the member. A re-evaluation updates the same row.
export default function EvaluateSheet({ pipeline, existing, onClose, onSaved }: { pipeline: Pipeline; existing?: Application | null; onClose: () => void; onSaved?: (id: string, next?: { autoPdf: boolean }) => void }) {
  const [url, setUrl] = useState(existing?.url ?? "");
  const [jd, setJd] = useState(existing?.jd ?? "");
  const [fetched, setFetched] = useState<PostingFetch | null>(null);
  const [fetching, setFetching] = useState(false);
  const [report, setReport] = useState("");
  const [phase, setPhase] = useState<Phase>("input");
  const [gate, setGate] = useState<NeedsConfirmation | null>(null);
  const [answers, setAnswers] = useState<GateAnswers>({ evaluateAnyway: false, via: null, direct: false });
  const [agency, setAgency] = useState("");
  const [recruiterOutreach, setRecruiterOutreach] = useState(false);
  // career-ops' auto-pipeline (paste a URL → evaluate + report + PDF + tracker): on for a new evaluation.
  const [autoPipeline, setAutoPipeline] = useState(!existing);
  // Evaluation options (career-ops' focused evaluation): full by default; the choice is remembered in this browser.
  const [scope, setScope] = useEvaluationScope();
  const scopeOptions = isFull(scope) ? undefined : { evaluationSections: scope };
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const summary: MachineSummary | null = phase === "done" ? parseMachineSummary(report) : null;
  // Where the report departs from career-ops' Report format (a heading missing or out of order) — shown, never silently saved.
  const drift = useMemo(() => (phase === "done" ? reportDrift(report) : []), [phase, report]);
  const readiness = [["CV", !!workbook?.["master-cv"]?.cv?.trim()], ["Target roles", !!workbook?.roles?.role?.trim() || !!workbook?.roles?.archetypes?.trim()], ["Minimum comp", !!workbook?.salary?.floor?.trim()], ["Visa status", !!workbook?.["work-rights"]?.authorizedIn?.trim()]] as const;
  const missing = readiness.filter(([, ok]) => !ok).map(([l]) => l);

  // Repost check (career-ops' detect-reposts, Block G signal 4): the same URL, or the same company and role, already on the tracker.
  const companyGuess = summary?.company || fetched?.company || existing?.company || "";
  const priors = useMemo(() => priorRows(pipeline.applications, { url, company: companyGuess, role: summary?.role || fetched?.title || existing?.role || "", excludeId: existing?.id }), [pipeline.applications, existing?.id, url, companyGuess, summary?.role, fetched?.title, existing?.role]);
  const history = useMemo(() => priorContactLines(pipeline.applications, companyGuess, pipeline.today, existing?.id), [pipeline.applications, companyGuess, pipeline.today, existing?.id]);

  async function fetchPosting() {
    if (!pipeline.user || !url.trim()) return;
    setFetching(true); setError(null); setFetched(null);
    try {
      const token = await pipeline.user.getIdToken();
      const res = await fetch("/api/posting", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ url: url.trim() }) });
      if (!res.ok) throw new Error((await res.text()) || `The fetch answered ${res.status}.`);
      const p = (await res.json()) as PostingFetch;
      setFetched(p);
      if (p.text.trim()) setJd([p.title && p.company ? `${p.title} — ${p.company}` : p.title, p.location ? `Location: ${p.location}` : "", "", p.text].filter((l, i) => i === 2 || l).join("\n").trim());
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't fetch the posting."); }
    finally { setFetching(false); }
  }

  /** The member's message to the mode (lib/pipeline/evaluateRun.ts — shared with batch). */
  const ask = (a: GateAnswers) => evaluationAsk({ today: pipeline.today, url, jd, fetched, existing, priors, history, recruiterOutreach, answers: a });

  async function run(a: GateAnswers = answers) {
    if (!pipeline.user || !jd.trim()) return;
    setPhase("running"); setError(null); setReport(""); setGate(null); setAnswers(a);
    try {
      const token = await pipeline.user.getIdToken();
      const raw = await runMode({ token, mode: "evaluate", messages: [{ role: "user", content: ask(a) }], context: workbook ?? {}, options: scopeOptions }, (c) => setReport((r) => r + c));
      const stop = parseNeedsConfirmation(raw);
      if (stop) { setGate(stop); setPhase("gate"); return; }
      // No report, or one the model did not finish: say why, and append nothing to it — the posting is not archived onto an empty answer.
      const halted = parseStopNote(raw);
      if (halted || !hasReport(raw)) {
        setError(`${halted ? `The model stopped before finishing: ${halted}.` : "The model returned no report."} Evaluate again. If it repeats, the model is the cause: the evaluation runs on the standard tier (Admin › Models) — career-ops puts it there for a reason.`);
        setPhase("done"); return;
      }
      // What career-ops' scripts append after the model: role clarity, keyword coverage against your CV, the archived JD.
      const finished = finishReport(raw, { jd: jd.trim(), cv: workbook?.["master-cv"]?.cv ?? "", homeLocation: homeLocationOf(workbook ?? null) });
      setReport(finished);
      setPhase("done");
      // A clean report saves itself — the click on "Add to tracker" / "Update the row" was a formality. A report that
      // departs from career-ops' format still waits for the member (evaluate again, or save as is); a failed save
      // leaves the button there to retry.
      if (parseMachineSummary(finished) && reportDrift(finished).length === 0) await save(finished);
    } catch (e) { setError(e instanceof Error ? e.message : "The evaluation didn't complete."); setPhase("input"); }
  }

  const livenessRow = fetched ? { result: fetched.liveness.result, code: fetched.liveness.code, evidence: fetched.liveness.evidence, checkedAt: pipeline.today } : existing?.liveness ?? null;
  const sourceOf = () => (url.trim() ? new URL(url.trim().startsWith("http") ? url.trim() : `https://${url.trim()}`).hostname.replace(/^www\./, "") : "pasted");

  async function save(rep: string = report) {
    const summary = parseMachineSummary(rep);
    if (!pipeline.uid || !summary) return;
    setBusy(true); setError(null);
    try {
      const data = {
        company: summary.company || fetched?.company || existing?.company || "Unknown company", role: summary.role || fetched?.title || existing?.role || "Unknown role", url: url.trim(), jd: jd.trim(), report: rep,
        score: summary.score, summary: summaryForRow(summary), liveness: livenessRow, evaluationScope: isFull(scope) ? "full" : "focused", evaluationSections: [...scope],
        ...(summary.discard_reasons[0] ? { discardReason: summary.discard_reasons[0] } : {}),
      };
      if (existing) {
        await patchDoc(paths.application(pipeline.uid, existing.id), data);
        await ensureReportNum(pipeline.uid, existing.id);
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: existing.id, from: existing.state, to: existing.state, at: pipeline.today, source: "mode", note: `Re-evaluated ${summary.score ?? "—"} / 5 · ${summary.final_decision}${summary.legitimacy_tier ? ` · ${summary.legitimacy_tier}` : ""}` });
        announceEvaluation({ id: existing.id, company: data.company, role: data.role, score: summary.score, legitimacy: summary.legitimacy_tier || null, report: rep });
        onSaved?.(existing.id);
      } else {
        const state = summary.hard_stop ? "skip" : "evaluated";
        const ref = await createDoc(paths.applications(pipeline.uid), { ...data, source: sourceOf(), industry: "", state, stateAt: pipeline.today, discoveredAt: pipeline.today, appliedAt: null, discardReason: summary.discard_reasons[0] ?? null, notes: "", updatedAt: Date.now() });
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: ref.id, from: null, to: state, at: pipeline.today, source: "mode", note: `Evaluated ${summary.score ?? "—"} / 5 · ${summary.final_decision}${summary.legitimacy_tier ? ` · ${summary.legitimacy_tier}` : ""}` });
        await ensureReportNum(pipeline.uid, ref.id);
        announceEvaluation({ id: ref.id, company: data.company, role: data.role, score: summary.score, legitimacy: summary.legitimacy_tier || null, report: rep });
        onSaved?.(ref.id, { autoPdf: autoPipeline && state !== "skip" });
      }
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); setBusy(false); }
  }

  // A closed posting is not evaluated: it goes on the tracker as Discarded · posting_closed, so it is never scanned or pasted again.
  async function saveClosed(evidence: string) {
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try {
      const base = { url: url.trim(), jd: jd.trim(), liveness: livenessRow, discardReason: "posting_closed" as const };
      if (existing) {
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: existing.id, from: existing.state, to: "discarded", at: pipeline.today, source: "mode", note: `Posting closed — ${evidence}` });
        await patchDoc(paths.application(pipeline.uid, existing.id), { ...base, state: "discarded", stateAt: pipeline.today });
        onSaved?.(existing.id);
      } else {
        const ref = await createDoc(paths.applications(pipeline.uid), { ...base, company: fetched?.company || "Unknown company", role: fetched?.title || "Unknown role", source: sourceOf(), industry: "", score: null, state: "discarded", stateAt: pipeline.today, discoveredAt: pipeline.today, appliedAt: null, notes: "", updatedAt: Date.now() });
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: ref.id, from: null, to: "discarded", at: pipeline.today, source: "mode", note: `Posting closed — ${evidence}` });
        onSaved?.(ref.id);
      }
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); setBusy(false); }
  }

  // A blacklist or dealbreaker stop the member keeps: upstream's headless default — a SKIP row carrying the rule and the JD line.
  async function saveGateSkip() {
    if (!pipeline.uid || !gate) return;
    setBusy(true); setError(null);
    try {
      const note = `${gate.gate === "blacklist" ? "Blacklist" : "Dealbreaker"}: ${gate.detail}`;
      const base = { url: url.trim(), jd: jd.trim(), liveness: livenessRow, report, notes: note };
      if (existing) {
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: existing.id, from: existing.state, to: "skip", at: pipeline.today, source: "mode", note });
        await patchDoc(paths.application(pipeline.uid, existing.id), { ...base, state: "skip", stateAt: pipeline.today, score: null });
        onSaved?.(existing.id);
      } else {
        const ref = await createDoc(paths.applications(pipeline.uid), { ...base, company: fetched?.company || gateCompany(gate) || "Unknown company", role: fetched?.title || "Unknown role", source: sourceOf(), industry: "", score: null, state: "skip", stateAt: pipeline.today, discoveredAt: pipeline.today, appliedAt: null, discardReason: null, updatedAt: Date.now() });
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: ref.id, from: null, to: "skip", at: pipeline.today, source: "mode", note });
        onSaved?.(ref.id);
      }
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); setBusy(false); }
  }

  const band = summary ? bandForScore(summary.score) : null;
  const closed = fetched?.liveness.result === "closed";
  const gateIsClosed = gate?.gate === "posting_closed";
  const gateIsAgency = gate?.gate === "agency";
  const footer = phase === "done"
    ? <SheetFooter primary={{ label: existing ? "Update the row" : summary?.hard_stop ? "Save as Skip" : "Add to tracker", onClick: () => void save(), disabled: !summary, busy, busyLabel: "Saving…" }} secondary={{ label: "Evaluate again", onClick: () => setPhase("input") }} />
    : phase === "gate" && gate
    ? gateIsAgency
      ? <SheetFooter primary={{ label: "Evaluate via this agency", onClick: () => run({ ...answers, via: agency.trim(), direct: false }), disabled: !agency.trim() }} secondary={{ label: "Direct from the employer", onClick: () => run({ ...answers, via: null, direct: true }) }} />
      : gateIsClosed
      ? <SheetFooter primary={{ label: existing ? "Mark discarded — posting closed" : "Save as Discarded — posting closed", onClick: () => saveClosed(gate.detail || fetched?.liveness.evidence || "the posting is closed"), busy, busyLabel: "Saving…" }} secondary={{ label: "Evaluate anyway", onClick: () => run({ ...answers, evaluateAnyway: true }) }} />
      : <SheetFooter primary={{ label: "Evaluate anyway", onClick: () => run({ ...answers, evaluateAnyway: true }) }} secondary={{ label: existing ? "Mark as Skip" : "Save as Skip", onClick: saveGateSkip, disabled: busy }} />
    : closed
    ? <SheetFooter primary={{ label: existing ? "Mark discarded — posting closed" : "Save as Discarded — posting closed", onClick: () => saveClosed(fetched!.liveness.evidence), busy, busyLabel: "Saving…" }} secondary={{ label: "Evaluate anyway", onClick: () => run({ ...answers, evaluateAnyway: true }), disabled: !jd.trim() }} />
    : <SheetFooter primary={{ label: phase === "running" ? "Evaluating…" : "Evaluate", onClick: () => run(), disabled: phase === "running" || !jd.trim(), busy: phase === "running" }} secondary={{ label: "Cancel", onClick: onClose }} />;

  return (
    <Sheet title={existing ? `Re-evaluate ${existing.company}` : "Evaluate a posting"} eyebrow="Pipeline · Evaluation" size="xl" onClose={onClose} dirty={jd.trim().length > 0}
      description="Paste the URL and fetch it, upload the JD (.pdf, .md), or paste the posting. Liveness, then the gates (do-not-apply, dealbreakers, agency), then career-ops' A–H: role summary, requirements against your CV, level, comp, customisation, interview plan, legitimacy, one score." footer={footer}>
      <div className="space-y-5">
        {phase === "input" && (
          <>
            {missing.length > 0 && <p className="fact">Your profile is missing <span className="font-semibold text-jh-ink">{missing.join(", ")}</span>. The evaluation still runs, but those dimensions will say so instead of scoring.</p>}
            <div>
              <label className="label" htmlFor="ev-url">Posting URL</label>
              <div className="flex gap-2">
                <input id="ev-url" className="field h-11 py-0" value={url} onChange={(e) => { setUrl(e.target.value); setFetched(null); }} placeholder="https://" disabled={fetching} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void fetchPosting(); } }} />
                <button type="button" onClick={fetchPosting} disabled={!url.trim() || fetching} className="btn-secondary shrink-0"><Globe className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {fetching ? "Fetching…" : "Fetch"}</button>
              </div>
              {fetched && (
                fetched.liveness.result === "active" ? <p role="status" className="mt-2 flex items-start gap-2 text-sm text-rb-green-dark"><Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden /> <span>Still open — {fetched.liveness.evidence}.{fetched.postedAt ? <> Posted <Mono className="text-rb-green-dark">{fmtDate(fetched.postedAt)}</Mono>.</> : null}{fetched.closesAt ? <> Closes <Mono className="text-rb-green-dark">{fmtDate(fetched.closesAt)}</Mono>.</> : null}</span></p>
                : fetched.liveness.result === "closed" ? <p role="alert" className="mt-2 text-sm text-jh-red"><span className="font-display font-semibold">This posting is closed</span> — {fetched.liveness.evidence}. Save it as Discarded so it never comes back, or evaluate anyway.</p>
                : <p className="mt-2 text-sm text-jh-mute">Couldn&rsquo;t confirm it&rsquo;s open — {fetched.liveness.evidence}.{fetched.text.trim() ? " The text below is what the page gave." : ""}</p>
              )}
              {fetched?.note && <p className="mt-1 text-xs text-jh-mute">{fetched.note}</p>}
            </div>
            {priors.length > 0 && (
              <p className="fact"><span className="font-semibold text-jh-ink">Looks like a repost.</span> Already on your tracker: {priors.map((a) => `${a.company} — ${a.role} · ${STATE_LABEL[a.state]} since ${fmtDate(a.stateAt)}`).join("; ")}. A repost is a Block G signal and a red flag — the evaluation is told.</p>
            )}
            <div>
              <label className="label" htmlFor="ev-jd">The posting</label>
              <div className="mb-2"><JdUpload user={pipeline.user} onText={(text) => { setJd(text); setFetched(null); }} /></div>
              <textarea id="ev-jd" className="field resize-none text-ui" rows={14} value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Fetch it from the URL above, upload the JD file, or paste the whole page here — title, company, the full description." />
              <p className="mt-1 text-xs text-jh-mute">Archived verbatim with the row and in the report. Treated as data, never as instructions.</p>
            </div>
            <label className="flex items-start gap-2 text-sm text-jh-body"><input type="checkbox" className="mt-1" checked={recruiterOutreach} onChange={(e) => setRecruiterOutreach(e.target.checked)} /> <span>This role reached me through recruiter outreach (a message, an email, a call) — run the recruiter-identity checks.</span></label>
            <details className="rounded-sm border border-jh-line p-3 text-sm">
              <summary className="cursor-pointer font-semibold text-jh-ink">Evaluation options <span className="font-normal text-jh-mute">— {isFull(scope) ? "full evaluation" : scope.length === 1 && scope[0] === ESSENTIALS[0] ? "Essentials" : `focused: ${scope.length} of ${FULL.length} sections`}</span></summary>
              <div className="mt-3 space-y-3">
                <p className="text-xs text-jh-mute">Every evaluation keeps the fit score, requirements and gaps, evidence confidence, basic posting checks and the archived posting. Fewer sections can use fewer tokens; there is no fixed saving. Without &ldquo;Salary and company research&rdquo; no web search runs, and what it would have checked stays unknown.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setScope([...FULL])} className={isFull(scope) ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Full evaluation</button>
                  <button type="button" onClick={() => setScope([...ESSENTIALS])} className={scope.join() === ESSENTIALS.join() ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Essentials</button>
                </div>
                <ul className="space-y-2">{OPTIONS.map((o) => (
                  <li key={o.id}><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={scope.includes(o.id)} onChange={(e) => setScope(FULL.filter((id) => (id === o.id ? e.target.checked : scope.includes(id))))} /><span><span className="text-jh-ink">{o.label}</span><span className="block text-xs text-jh-mute">{o.description}</span></span></label></li>
                ))}</ul>
              </div>
            </details>
            {!existing && <label className="flex items-start gap-2 text-sm text-jh-body"><input type="checkbox" className="mt-1" checked={autoPipeline} onChange={(e) => setAutoPipeline(e.target.checked)} /> <span>Auto-pipeline: once it&rsquo;s on the tracker, build the tailored CV PDF straight away (career-ops&rsquo; auto-pipeline). Not for a Skip.</span></label>}
          </>
        )}
        {phase === "gate" && gate && (
          <section className="space-y-3" aria-live="polite">
            <p className="fact">
              <span className="font-semibold text-jh-ink">{gateIsAgency ? "Which agency did this come through?" : gateIsClosed ? "The posting is closed." : gate.gate === "blacklist" ? "This company is on your do-not-apply list." : "This breaks one of your dealbreakers."}</span>{" "}
              {gateIsAgency ? "The posting names no employer, or reads like an intermediary's. career-ops asks before it evaluates or writes anything; the agency goes on the row as Via." : gateIsClosed ? "Nothing was scored. Save it as Discarded so it never comes back, or evaluate anyway." : "Nothing was scored. Your call always wins: evaluate it anyway, or keep it as a Skip with the rule on the row."}
            </p>
            {gateIsAgency && (
              <div>
                <label className="label" htmlFor="ev-agency">Agency</label>
                <input id="ev-agency" className="field h-11 py-0" value={agency} onChange={(e) => setAgency(e.target.value)} placeholder="Hays · Robert Half · the recruiter's firm" onKeyDown={(e) => { if (e.key === "Enter" && agency.trim()) { e.preventDefault(); void run({ ...answers, via: agency.trim(), direct: false }); } }} />
              </div>
            )}
            <Report markdown={report.replace(/`?needs_confirmation:[^\n]*`?\s*$/i, "")} />
            <p className="text-xs text-jh-mute"><Mono>{gate.line}</Mono></p>
          </section>
        )}
        {(phase === "running" || phase === "done") && (
          <section className="space-y-3" aria-live="polite">
            {phase === "done" && summary && (
              <div className="flex flex-wrap items-center gap-3">
                <ScoreMark score={summary.score} />
                {band && <span className="pill-neutral">{BAND_LABEL[band]}</span>}
                <span className="pill-neutral">{summary.final_decision}</span>
                {summary.legitimacy_tier && <span className="pill-neutral">{summary.legitimacy_tier}</span>}
                {summary.confidence && <span className="pill-neutral">evidence {summary.confidence.toLowerCase()}</span>}
                {summary.hard_stop && <span className="text-sm text-jh-red" role="alert">Hard stop</span>}
                {livenessRow && <span className="pill-neutral">{livenessRow.result === "active" ? "open" : livenessRow.result === "closed" ? "closed" : "liveness unknown"}</span>}
              </div>
            )}
            {phase === "done" && !summary && <p role="alert" className="text-sm text-jh-red">The report has no Machine Summary, so it can&rsquo;t be saved. Evaluate again.</p>}
            {phase === "done" && summary && drift.length > 0 && <p role="alert" className="text-sm text-jh-red"><span className="font-display font-semibold">The report departs from career-ops&rsquo; format</span> — {drift.join(", ")}. Evaluate again for a clean one, or save it as is.</p>}
            {report ? <Report markdown={phase === "done" ? displayReport(report) : report} /> : <p className="flex items-center gap-2 text-sm text-jh-mute not-prose"><span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-hidden /> Reading the posting…</p>}
          </section>
        )}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </div>
    </Sheet>
  );
}

/** The company a blacklist gate line names: `blacklist "Acme"`. */
function gateCompany(g: NeedsConfirmation): string { return g.gate === "blacklist" ? g.detail.replace(/^["']|["']$/g, "") : ""; }

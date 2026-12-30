"use client";

import { announceEvaluation } from "@/lib/pipeline/firstScore";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Globe } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { displayReport, parseMachineSummary, priorContactLines, reportDrift, type MachineSummary, type NeedsConfirmation } from "@/lib/pipeline/evaluation";
import { evaluatedNote, evaluatedRow, named } from "@/lib/pipeline/evaluationOutcome";
import { effectiveStatus, TIMED_OUT, type EvaluationRun } from "@/lib/pipeline/evaluationRunState";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { bandForScore, BAND_LABEL, STATE_LABEL } from "@/lib/pipeline/stages";
import type { PostingFetch } from "@/app/api/posting/route";
import { evaluationAsk, priorRows, type GateAnswers } from "@/lib/pipeline/evaluateRun";
import { ensureReportNum } from "@/lib/pipeline/reportNum";
import { ESSENTIALS, FULL, OPTIONS, isFull, useEvaluationScope } from "@/lib/pipeline/evaluationScope";
import { fmtDate, Mono, Report, ScoreMark } from "./shared";
import JdUpload from "./JdUpload";
import { guessPosting } from "@/lib/pipeline/postingGuess";
import { marketOf, type Market } from "@/lib/pipeline/market";
import MarketSwitch from "./MarketSwitch";
import { AddingWord as Word } from "@/components/pipeline/Words";

type Phase = "input" | "running" | "gate" | "done";

// "Evaluate a posting" — career-ops' oferta, as a sheet: a URL is fetched and checked for liveness (fetch-jd +
// check-liveness), or the posting is pasted; the evaluate mode runs the gates, then A–H against THIS member's profile,
// CV and Story bank; the app appends what upstream's scripts append (role clarity, keyword coverage, the
// archived JD); the Machine Summary becomes the tracker row. A gate that stops the run asks the member, as upstream's
// interactive session does. A clean verdict is saved as soon as it is in; a gate or a report off career-ops' format waits for
// the member. A re-evaluation updates the same row.
//
// The run itself happens on the server (app/api/evaluate → lib/server/evaluate.ts): the sheet starts it, then follows its
// document — the report as it streams, then the outcome — so the member can close the sheet and the row still updates.
// A posting not yet on the tracker gets its row when the run starts. Opening the sheet on a row whose run is still out
// (running, a question, a report to review) picks it up again.
// onStarted: a new posting's run is out and its row exists — the page may hand over to that row, so the run is never out of sight.
export default function EvaluateSheet({ pipeline, existing, onClose, onSaved, onStarted }: { pipeline: Pipeline; existing?: Application | null; onClose: () => void; onSaved?: (id: string, next?: { autoPdf: boolean }) => void; onStarted?: (id: string) => void }) {
  const [url, setUrl] = useState(existing?.url ?? "");
  const [jd, setJd] = useState(existing?.jd ?? "");
  // A new row's market, when the member picks one (else the default below).
  const [marketPick, setMarketPick] = useState<Market | null>(null);
  const [fetched, setFetched] = useState<PostingFetch | null>(null);
  const [fetching, setFetching] = useState(false);
  // Where a new posting came from — a referral or an intro puts it in the hidden market (lib/pipeline/market.ts).
  const [source, setSource] = useState("");
  // Who it's with and the role, as the member types them on a new posting — a referral's JD often names no employer.
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [report, setReport] = useState("");
  // A run still out on this row (running, waiting for an answer, a report to review, failed): the sheet opens on it.
  const resumable = existing?.evaluationRun && existing.evaluationRun.status !== "done" ? existing.evaluationRun : null;
  const [phase, setPhase] = useState<Phase>(resumable ? "running" : "input");
  const [runId, setRunId] = useState<string | null>(resumable?.id ?? null);
  /** The row the run belongs to — `existing`, or the one the server created for a new posting. */
  const [rowId, setRowId] = useState<string | null>(existing?.id ?? null);
  const [now, setNow] = useState(() => Date.now());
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
  const { data: liveRun } = useLiveDoc<EvaluationRun>(pipeline.uid && runId ? paths.evaluationRun(pipeline.uid, runId) : null);
  const summary: MachineSummary | null = phase === "done" ? parseMachineSummary(report) : null;
  // Where the report departs from career-ops' Report format (a heading missing or out of order) — shown, never silently saved.
  const drift = useMemo(() => (phase === "done" ? reportDrift(report) : []), [phase, report]);
  const readiness = [["CV", !!workbook?.["master-cv"]?.cv?.trim()], ["Target roles", !!workbook?.roles?.role?.trim() || !!workbook?.roles?.archetypes?.trim()], ["Minimum comp", !!workbook?.salary?.floor?.trim()], ["Visa status", !!workbook?.["work-rights"]?.authorizedIn?.trim()]] as const;
  const missing = readiness.filter(([, ok]) => !ok).map(([l]) => l);

  /** No URL fetched: the row's name from the JD's own opening, until the report names it. */
  const guess = guessPosting(jd);
  /** A new posting's name: what the member typed, else the fetched page, else the JD's opening. */
  const suggestedCompany = fetched?.company || guess.company, suggestedRole = fetched?.title || guess.role;
  const rowCompany = company.trim().slice(0, 200) || suggestedCompany, rowRole = role.trim().slice(0, 200) || suggestedRole;
  // Repost check (career-ops' detect-reposts, Block G signal 4): the same URL, or the same company and role, already on the tracker.
  const companyGuess = named(summary?.company) || (existing ? existing.company : rowCompany) || "";
  const priors = useMemo(() => priorRows(pipeline.applications, { url, company: companyGuess, role: named(summary?.role) || (existing ? existing.role : rowRole) || "", excludeId: existing?.id }), [pipeline.applications, existing, url, companyGuess, summary?.role, rowRole]);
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
  const ask = (a: GateAnswers) => evaluationAsk({ today: pipeline.today, url, jd, fetched, existing, priors, history, recruiterOutreach, answers: a, entered: existing ? undefined : { company, role, source } });

  async function run(a: GateAnswers = answers) {
    if (!pipeline.user || !jd.trim()) return;
    setPhase("running"); setError(null); setReport(""); setGate(null); setAnswers(a);
    try {
      const token = await pipeline.user.getIdToken();
      const res = await fetch("/api/evaluate", {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message: ask(a), url: url.trim(), jd: jd.trim(), today: pipeline.today, liveness: livenessRow, sections: scopeOptions?.evaluationSections ?? null, autoPipeline: !existing && autoPipeline,
          ...(rowId ? { applicationId: rowId } : { newRow: { company: rowCompany, role: rowRole, source: rowSource, market: rowMarket } }),
        }),
      });
      if (!res.ok) throw new Error((await res.text()) || `The evaluation answered ${res.status}.`);
      const started = (await res.json()) as { runId: string; applicationId: string };
      setRowId(started.applicationId); setRunId(started.runId);
      if (!rowId) onStarted?.(started.applicationId);
    } catch (e) { setError(e instanceof Error ? e.message : "The evaluation didn't start."); setPhase("input"); }
  }

  // While a run is out, a clock: a run past the server's time limit reads as cut off (lib/pipeline/evaluationRunState.ts).
  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [phase]);

  // Follow the run: its text as it streams, then its outcome — read during render, once per run and status.
  const status = liveRun && runId ? effectiveStatus(liveRun, now) : null;
  const outcomeKey = status && status !== "running" ? `${runId}:${status}` : null;
  const [seen, setSeen] = useState<{ run: EvaluationRun | null; key: string | null }>({ run: null, key: null });
  if (liveRun && (liveRun !== seen.run || outcomeKey !== seen.key)) {
    setSeen({ run: liveRun, key: outcomeKey });
    setReport(liveRun.text ?? "");
    // Picked up again on a row whose posting the sheet doesn't hold: the run's own copy.
    if (liveRun.input && !jd.trim()) { setJd(liveRun.input.jd); if (!url.trim()) setUrl(liveRun.input.url); }
    if (outcomeKey && outcomeKey !== seen.key) {
      if (status === "gate" && liveRun.gate) { setGate(liveRun.gate); setPhase("gate"); }
      else if (status === "error") { setError(liveRun.status === "running" ? TIMED_OUT : liveRun.error ?? "The evaluation didn't complete."); setPhase("done"); }
      else if (status === "review") setPhase("done");
    }
  }
  // A report the server saved: announce it and hand over, as the sheet's own save did.
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (status !== "done" || !liveRun?.saved || !outcomeKey || announced.current === outcomeKey) return;
    announced.current = outcomeKey;
    const s = parseMachineSummary(liveRun.text);
    const id = liveRun.applicationId;
    if (s) announceEvaluation({ id, company: named(s.company) || fetched?.company || existing?.company || "", role: named(s.role) || fetched?.title || existing?.role || "", score: s.score, legitimacy: s.legitimacy_tier || null, report: liveRun.text });
    onSaved?.(id, liveRun.input?.autoPipeline ? { autoPdf: liveRun.to !== "skip" } : undefined);
    onClose();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per saved run; the rest is read at that moment
  }, [outcomeKey]);

  const livenessRow = fetched ? { result: fetched.liveness.result, code: fetched.liveness.code, evidence: fetched.liveness.evidence, checkedAt: pipeline.today } : existing?.liveness ?? null;
  const urlHost = url.trim() ? hostOf(url.trim()) : "";
  const rowSource = source.trim().slice(0, 200) || urlHost || "pasted";
  // A new row's market: the member's pick, else from a posting link visible and by hand hidden (a source naming people: hidden).
  const rowMarket: Market = marketPick ?? marketOf({ state: "discovered", source: rowSource, url });

  /** The row a save writes to: the one the run belongs to, when there is one. */
  const target = rowId ?? existing?.id ?? null;
  const rowNow = () => pipeline.applications.find((x) => x.id === target) ?? existing ?? null;

  // A report the member saves by hand — one in review (off career-ops' format). A clean one was saved by the server.
  async function save(rep: string = report) {
    const summary = parseMachineSummary(rep);
    if (!pipeline.uid || !summary) return;
    setBusy(true); setError(null);
    try {
      const sections = isFull(scope) ? null : [...scope];
      const current = rowNow();
      let id = target;
      if (!id) {
        const ref = await createDoc(paths.applications(pipeline.uid), { company: rowCompany || "Unknown company", role: rowRole || "Unknown role", url: url.trim(), source: rowSource, market: rowMarket, industry: "", score: null, state: "discovered", stateAt: pipeline.today, discoveredAt: pipeline.today, appliedAt: null, notes: "", updatedAt: Date.now() });
        id = ref.id;
      }
      const { patch, from, to } = evaluatedRow(summary, { row: current ?? { state: "discovered", company: rowCompany, role: rowRole }, report: rep, url: url.trim(), jd: jd.trim(), liveness: livenessRow, sections, today: pipeline.today });
      await patchDoc(paths.application(pipeline.uid, id), { ...patch, evaluationRun: null });
      await createDoc(paths.statusEvents(pipeline.uid), { applicationId: id, from: current ? from : null, to, at: pipeline.today, source: "mode", note: evaluatedNote(summary, !!current && from !== "discovered") });
      await ensureReportNum(pipeline.uid, id);
      if (runId) await patchDoc(paths.evaluationRun(pipeline.uid, runId), { status: "done", saved: true, to });
      announceEvaluation({ id, company: String(patch.company), role: String(patch.role), score: summary.score, legitimacy: summary.legitimacy_tier || null, report: rep });
      onSaved?.(id, existing ? undefined : { autoPdf: autoPipeline && to !== "skip" });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); setBusy(false); }
  }

  // A closed posting is not evaluated: it goes on the tracker as Discarded · posting_closed, so it is never scanned or pasted again.
  async function saveClosed(evidence: string) {
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try {
      const base = { url: url.trim(), jd: jd.trim(), liveness: livenessRow, discardReason: "posting_closed" as const };
      const current = rowNow();
      if (target && current) {
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: target, from: current.state, to: "discarded", at: pipeline.today, source: "mode", note: `Posting closed — ${evidence}` });
        await patchDoc(paths.application(pipeline.uid, target), { ...base, state: "discarded", stateAt: pipeline.today, evaluationRun: null });
        onSaved?.(target);
      } else {
        const ref = await createDoc(paths.applications(pipeline.uid), { ...base, company: rowCompany || "Unknown company", role: rowRole || "Unknown role", source: rowSource, market: rowMarket, industry: "", score: null, state: "discarded", stateAt: pipeline.today, discoveredAt: pipeline.today, appliedAt: null, notes: "", updatedAt: Date.now() });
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
      const current = rowNow();
      if (target && current) {
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: target, from: current.state, to: "skip", at: pipeline.today, source: "mode", note });
        await patchDoc(paths.application(pipeline.uid, target), { ...base, state: "skip", stateAt: pipeline.today, score: null, evaluationRun: null });
        if (runId) await patchDoc(paths.evaluationRun(pipeline.uid, runId), { status: "done", saved: false });
        onSaved?.(target);
      } else {
        const ref = await createDoc(paths.applications(pipeline.uid), { ...base, company: company.trim() || fetched?.company || gateCompany(gate) || guess.company || "Unknown company", role: rowRole || "Unknown role", source: rowSource, market: rowMarket, industry: "", score: null, state: "skip", stateAt: pipeline.today, discoveredAt: pipeline.today, appliedAt: null, discardReason: null, updatedAt: Date.now() });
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
    ? <SheetFooter primary={{ label: existing ? <Word k="adding.evaluate.update-the-row" /> : summary?.hard_stop ? <Word k="adding.evaluate.save-as-skip" /> : <Word k="adding.evaluate.add-to-tracker" />, onClick: () => void save(), disabled: !summary, busy, busyLabel: <Word k="adding.evaluate.saving" /> }} secondary={{ label: <Word k="adding.evaluate.evaluate-again" />, onClick: () => setPhase("input") }} />
    : phase === "gate" && gate
    ? gateIsAgency
      ? <SheetFooter primary={{ label: <Word k="adding.evaluate.evaluate-via-this-agency" />, onClick: () => run({ ...answers, via: agency.trim(), direct: false }), disabled: !agency.trim() }} secondary={{ label: <Word k="adding.evaluate.direct-from-the-employer" />, onClick: () => run({ ...answers, via: null, direct: true }) }} />
      : gateIsClosed
      ? <SheetFooter primary={{ label: existing ? <Word k="adding.evaluate.mark-discarded-posting-closed" /> : <Word k="adding.evaluate.save-as-discarded-posting-closed" />, onClick: () => saveClosed(gate.detail || fetched?.liveness.evidence || "the posting is closed"), busy, busyLabel: <Word k="adding.evaluate.saving" /> }} secondary={{ label: <Word k="adding.evaluate.evaluate-anyway" />, onClick: () => run({ ...answers, evaluateAnyway: true }) }} />
      : <SheetFooter primary={{ label: <Word k="adding.evaluate.evaluate-anyway" />, onClick: () => run({ ...answers, evaluateAnyway: true }) }} secondary={{ label: existing ? <Word k="adding.evaluate.mark-as-skip" /> : <Word k="adding.evaluate.save-as-skip" />, onClick: saveGateSkip, disabled: busy }} />
    : closed
    ? <SheetFooter primary={{ label: existing ? <Word k="adding.evaluate.mark-discarded-posting-closed" /> : <Word k="adding.evaluate.save-as-discarded-posting-closed" />, onClick: () => saveClosed(fetched!.liveness.evidence), busy, busyLabel: <Word k="adding.evaluate.saving" /> }} secondary={{ label: <Word k="adding.evaluate.evaluate-anyway" />, onClick: () => run({ ...answers, evaluateAnyway: true }), disabled: !jd.trim() }} />
    : <SheetFooter primary={{ label: phase === "running" ? <Word k="adding.evaluate.evaluating" /> : <Word k="adding.evaluate.evaluate" />, onClick: () => run(), disabled: phase === "running" || !jd.trim(), busy: phase === "running" }} secondary={{ label: <Word k="adding.evaluate.cancel" />, onClick: onClose }} />;

  return (
    <Sheet title={existing ? <Word k="adding.evaluate.re-evaluate" v={{ company: existing.company }} /> : <Word k="adding.evaluate.evaluate-a-posting" />} eyebrow="Pipeline · Evaluation" size="xl" onClose={onClose} dirty={phase === "input" && jd.trim().length > 0}
      description={<Word k="adding.evaluate.paste-the-url-and-fetch-it" />} footer={footer}>
      <div className="space-y-5">
        {phase === "input" && (
          <>
            {missing.length > 0 && <p className="fact"><Word k="adding.evaluate.your-profile-is-missing" />{" "}<span className="font-semibold text-jh-ink">{missing.join(", ")}</span><Word k="adding.evaluate.the-evaluation-still-runs-but-those" /></p>}
            <div>
              <label className="label" htmlFor="ev-url"><Word k="adding.evaluate.posting-url" /></label>
              <div className="flex gap-2">
                <input id="ev-url" className="field h-11 py-0" value={url} onChange={(e) => { setUrl(e.target.value); setFetched(null); }} placeholder="https://" disabled={fetching} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void fetchPosting(); } }} />
                <button type="button" onClick={fetchPosting} disabled={!url.trim() || fetching} className="btn-secondary shrink-0"><Globe className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {fetching ? <Word k="adding.evaluate.fetching" /> : <Word k="adding.evaluate.fetch" />}</button>
              </div>
              {fetched && (
                fetched.liveness.result === "active" ? <p role="status" className="mt-2 flex items-start gap-2 text-sm text-rb-green-dark"><Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden /> <span><Word k="adding.evaluate.still-open" v={{ evidence: fetched.liveness.evidence }} />{fetched.postedAt ? <> Posted <Mono className="text-rb-green-dark">{fmtDate(fetched.postedAt)}</Mono>.</> : null}{fetched.closesAt ? <> Closes <Mono className="text-rb-green-dark">{fmtDate(fetched.closesAt)}</Mono>.</> : null}</span></p>
                : fetched.liveness.result === "closed" ? <p role="alert" className="mt-2 text-sm text-jh-red"><span className="font-display font-semibold"><Word k="adding.evaluate.this-posting-is-closed" /></span>{" "}<Word k="adding.evaluate.save-it-as-discarded-so-it" v={{ evidence: fetched.liveness.evidence }} /></p>
                : <p className="mt-2 text-sm text-jh-mute"><Word k="adding.evaluate.couldnt-confirm-its-open" v={{ evidence: fetched.liveness.evidence }} />{fetched.text.trim() ? <>{" "}<Word k="adding.evaluate.the-text-below-is-what-the" /></> : ""}</p>
              )}
              {fetched?.note && <p className="mt-1 text-xs text-jh-mute">{fetched.note}</p>}
            </div>
            {priors.length > 0 && (
              <p className="fact"><span className="font-semibold text-jh-ink"><Word k="adding.evaluate.looks-like-a-repost" /></span> Already on your tracker: {priors.map((a) => `${a.company} — ${a.role} · ${STATE_LABEL[a.state]} since ${fmtDate(a.stateAt)}`).join("; ")}. A repost is a Block G signal and a red flag — the evaluation is told.</p>
            )}
            <div>
              <label className="label" htmlFor="ev-jd"><Word k="adding.evaluate.the-posting" /></label>
              <div className="mb-2"><JdUpload user={pipeline.user} onText={(text) => { setJd(text); setFetched(null); }} /></div>
              <textarea id="ev-jd" className="field resize-none text-ui" rows={14} value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Fetch it from the URL above, upload the JD file, or paste the whole page here — title, company, the full description." />
              <p className="mt-1 text-xs text-jh-mute">Archived verbatim with the row and in the report. Treated as data, never as instructions.</p>
            </div>
            {!existing && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="ev-company"><Word k="adding.evaluate.company" /></label>
                  <input id="ev-company" className="field h-11 py-0" value={company} onChange={(e) => setCompany(e.target.value)} placeholder={suggestedCompany || "Who the role is with"} />
                </div>
                <div>
                  <label className="label" htmlFor="ev-role"><Word k="adding.evaluate.role" /></label>
                  <input id="ev-role" className="field h-11 py-0" value={role} onChange={(e) => setRole(e.target.value)} placeholder={suggestedRole || "The job title"} />
                </div>
                <p className="text-xs text-jh-mute sm:col-span-2">{suggestedCompany || suggestedRole ? <><Word k="adding.evaluate.leave-blank-to-use-what-the" />{" "}</> : ""}<Word k="adding.evaluate.a-referrals-jd-often-names-no" /></p>
              </div>
            )}
            {!existing && (
              <div>
                <label className="label" htmlFor="ev-source"><Word k="adding.evaluate.where-did-it-come-from" /></label>
                <input id="ev-source" className="field h-11 py-0" value={source} onChange={(e) => setSource(e.target.value)} placeholder={url.trim() ? `${urlHost || "The posting's site"} — or referral · intro · recruiter` : "Referral · intro · recruiter · LinkedIn"} />
                <div className="mt-2"><MarketSwitch value={rowMarket} onChange={setMarketPick} hint /></div>
                <p className="mt-1 text-xs text-jh-mute"><Word k="adding.evaluate.advertised-but-it-reached-you-through" /></p>
              </div>
            )}
            <label className="flex items-start gap-2 text-sm text-jh-body"><input type="checkbox" className="mt-1" checked={recruiterOutreach} onChange={(e) => setRecruiterOutreach(e.target.checked)} /> <span><Word k="adding.evaluate.this-role-reached-me-through-recruiter" /></span></label>
            <details className="rounded-sm border border-jh-line p-3 text-sm">
              <summary className="cursor-pointer font-semibold text-jh-ink"><Word k="adding.evaluate.evaluation-options" />{" "}<span className="font-normal text-jh-mute">— {isFull(scope) ? <Word k="adding.evaluate.full-evaluation" /> : scope.length === 1 && scope[0] === ESSENTIALS[0] ? <Word k="adding.evaluate.essentials" /> : <Word k="adding.evaluate.focused-of-sections" v={{ count: String(scope.length), total: String(FULL.length) }} />}</span></summary>
              <div className="mt-3 space-y-3">
                <p className="text-xs text-jh-mute">Every evaluation keeps the fit score, requirements and gaps, evidence confidence, basic posting checks and the archived posting. Fewer sections can use fewer tokens; there is no fixed saving. Without &ldquo;Salary and company research&rdquo; no web search runs, and what it would have checked stays unknown.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setScope([...FULL])} className={isFull(scope) ? "btn-primary btn-sm" : "btn-secondary btn-sm"}><Word k="adding.evaluate.full-evaluation-2" /></button>
                  <button type="button" onClick={() => setScope([...ESSENTIALS])} className={scope.join() === ESSENTIALS.join() ? "btn-primary btn-sm" : "btn-secondary btn-sm"}><Word k="adding.evaluate.essentials" /></button>
                </div>
                <ul className="space-y-2">{OPTIONS.map((o) => (
                  <li key={o.id}><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={scope.includes(o.id)} onChange={(e) => setScope(FULL.filter((id) => (id === o.id ? e.target.checked : scope.includes(id))))} /><span><span className="text-jh-ink">{o.label}</span><span className="block text-xs text-jh-mute">{o.description}</span></span></label></li>
                ))}</ul>
              </div>
            </details>
            {!existing && <label className="flex items-start gap-2 text-sm text-jh-body"><input type="checkbox" className="mt-1" checked={autoPipeline} onChange={(e) => setAutoPipeline(e.target.checked)} /> <span><Word k="adding.evaluate.auto-pipeline-once-its-on-the" /></span></label>}
          </>
        )}
        {phase === "gate" && gate && (
          <section className="space-y-3" aria-live="polite">
            <p className="fact">
              <span className="font-semibold text-jh-ink">{gateIsAgency ? <Word k="adding.evaluate.which-agency-did-this-come-through" /> : gateIsClosed ? <Word k="adding.evaluate.the-posting-is-closed" /> : gate.gate === "blacklist" ? <Word k="adding.evaluate.this-company-is-on-your-do" /> : <Word k="adding.evaluate.this-breaks-one-of-your-dealbreakers" />}</span>{" "}
              {gateIsAgency ? <Word k="adding.evaluate.the-posting-names-no-employer-or" /> : gateIsClosed ? <Word k="adding.evaluate.nothing-was-scored-save-it-as" /> : <Word k="adding.evaluate.nothing-was-scored-your-call-always" />}
            </p>
            {gateIsAgency && (
              <div>
                <label className="label" htmlFor="ev-agency"><Word k="adding.evaluate.agency" /></label>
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
                {summary.confidence && <span className="pill-neutral"><Word k="adding.evaluate.evidence" v={{ list: summary.confidence.toLowerCase() }} /></span>}
                {summary.hard_stop && <span className="text-sm text-jh-red" role="alert"><Word k="adding.evaluate.hard-stop" /></span>}
                {livenessRow && <span className="pill-neutral">{livenessRow.result === "active" ? <Word k="adding.evaluate.open" /> : livenessRow.result === "closed" ? <Word k="adding.evaluate.closed" /> : <Word k="adding.evaluate.cant-tell-if-its-still-open" />}</span>}
              </div>
            )}
            {phase === "done" && !summary && <p role="alert" className="text-sm text-jh-red"><Word k="adding.evaluate.the-report-has-no-machine-summary" /></p>}
            {phase === "done" && summary && drift.length > 0 && <p role="alert" className="text-sm text-jh-red"><span className="font-display font-semibold"><Word k="adding.evaluate.the-report-is-missing-part-of" /></span>{" "}<Word k="adding.evaluate.evaluate-again-for-a-clean-one" v={{ list: drift.join(", ") }} /></p>}
            {phase === "running" && <p role="status" className="text-xs text-jh-mute"><Word k="adding.evaluate.running-on-our-server-you-can" /></p>}
            {report ? <Report markdown={phase === "done" ? displayReport(report) : report} /> : <p className="flex items-center gap-2 text-sm text-jh-mute not-prose"><span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-hidden />{" "}<Word k="adding.evaluate.reading-the-posting" /></p>}
          </section>
        )}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </div>
    </Sheet>
  );
}

/** The company a blacklist gate line names: `blacklist "Acme"`. */
function gateCompany(g: NeedsConfirmation): string { return g.gate === "blacklist" ? g.detail.replace(/^["']|["']$/g, "") : ""; }

/** A posting URL's site, as a row's source: "seek.co.nz". Empty for text that isn't a URL. */
function hostOf(u: string): string {
  try { return new URL(u.startsWith("http") ? u : `https://${u}`).hostname.replace(/^www\./, ""); } catch { return ""; }
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Copy } from "lucide-react";
import { analyzeInvite, formatInviteNote, matchInvite, selectApplyTarget } from "@/lib/pipeline/careerops/web/invite-match.mjs";
import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import { STATE_LABEL } from "@/lib/pipeline/stages";
import { appHref } from "@/lib/pipeline/routes";
import { fmtReportNum } from "@/lib/pipeline/reportLabel";
import { useText } from "@/components/text/TextProvider";
import { ADDING_TEXT } from "@/lib/text/adding";

type Candidate = { appNumber: number; company: string; role: string; status: string; matchConfidence: number; nameScore: number };
type Signals = { company: string | null; date: string | null; reqId: string | null; platform: string | null; isAIInterviewer: boolean; interviewer: string | null };
type Analysis = { signals: Signals; classification: "invite" | "rejection" | "unknown"; phraseStrength: "strong" | "weak" | null; matchedPhrases: string[]; candidates: Candidate[]; constraints: { key: string; tag: string; detail?: string }[]; clarificationDraft: { subject: string | null; body: string | null; skipped: boolean; skipReason: string | null } | null };

// career-ops' invite-match.mjs (vendored: the extractors, the invite / rejection classifier, the matcher, the
// clarification draft and the --apply confidence gate): paste an interview invite or a rejection, and it reads the
// company, date, req id, platform and interviewer, finds the application it belongs to — every plausible one when the
// company has several, never a silent guess — and offers the status change: Interview for an invite, Rejected for a
// rejection. Upstream's gate decides when one row is clear enough to preselect; otherwise you pick the row (its --id).
// Zero tokens; nothing changes until you press the button.
export default function InvitePaste({ pipeline, defaultOpen = false }: { pipeline: Pipeline; defaultOpen?: boolean }) {
  const tx = useText(ADDING_TEXT);
  const [open, setOpen] = useState(defaultOpen);
  const [text, setText] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [company, setCompany] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [copied, setCopied] = useState(false);

  // upstream's tracker rows: # is the row's place here; the app id is looked up from it.
  const rows = useMemo(() => pipeline.applications.map((a, i) => ({ num: i + 1, company: a.company, role: a.role, status: STATE_LABEL[a.state], notes: a.notes ?? "", date: a.discoveredAt, report: "" })), [pipeline.applications]);
  const appOf = (num: number) => pipeline.applications[num - 1];

  function read() {
    const r = analyzeInvite(text, rows, { readReport: (row: object) => appOf((row as { num: number }).num)?.report?.split("\n").slice(0, 40).join("\n") ?? "" }) as Analysis;
    setAnalysis(r); setCompany(r.signals.company ?? ""); setDone(""); setCopied(false);
    const gate = selectApplyTarget(r, null) as { target?: Candidate };
    setPicked(gate.target?.appNumber ?? null);
  }

  // A corrected company re-runs upstream's matcher on the same signals.
  const candidates: Candidate[] = useMemo(() => {
    if (!analysis) return [];
    if (company.trim() === (analysis.signals.company ?? "")) return analysis.candidates;
    return company.trim() ? (matchInvite({ ...analysis.signals, company: company.trim() }, rows) as Candidate[]) : [];
  }, [analysis, company, rows]);
  const gate = analysis ? (selectApplyTarget({ ...analysis, candidates }, null) as { target?: Candidate; error?: string }) : null;
  const target = candidates.find((c) => c.appNumber === picked) ?? null;
  const to = analysis?.classification === "invite" ? "interview" : analysis?.classification === "rejection" ? "rejected" : null;

  async function apply() {
    if (!pipeline.uid || !target || !to || !analysis) return;
    const app = appOf(target.appNumber);
    if (!app || app.state === to) return;
    setBusy(true);
    try {
      const note = to === "interview" ? (formatInviteNote(analysis.signals) as string) || "Interview invite pasted" : "Rejection pasted";
      await createDoc(paths.statusEvents(pipeline.uid), { applicationId: app.id, from: app.state, to, at: pipeline.today, source: "reply", note });
      await patchDoc(paths.application(pipeline.uid, app.id), { state: to, stateAt: pipeline.today });
      setDone(`${app.company} — ${app.role} moved to ${STATE_LABEL[to]}.`);
    } finally { setBusy(false); }
  }

  const draft = analysis?.clarificationDraft;
  return (
    <section className="card p-4" aria-label="Paste an invite or rejection">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span><span className="block font-display text-ui font-semibold text-jh-ink">{tx("adding.invite.paste-an-invite-or-rejection")}</span><span className="block text-sm text-jh-mute">Find the application it belongs to and move it on — no AI, nothing changes until you confirm.</span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-jh-mute transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          <textarea className="field" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("adding.invite.paste-the-whole-email-subject-line")} aria-label="Invite or rejection email" />
          <button type="button" onClick={read} disabled={!text.trim()} className="btn-secondary btn-sm">{tx("adding.invite.read-it")}</button>

          {analysis && (
            <div className="space-y-4">
              <p className="text-sm text-jh-body">
                <span className="font-semibold text-jh-ink">{analysis.classification === "invite" ? tx("adding.invite.an-interview-invite") : analysis.classification === "rejection" ? tx("adding.invite.a-rejection") : tx("adding.invite.neither-an-invite-nor-a-rejection")}</span>
                {analysis.phraseStrength && <span className="text-jh-mute">{" "}{tx("adding.invite.wording", { strength: analysis.phraseStrength })}{analysis.matchedPhrases.length ? ` (“${analysis.matchedPhrases[0]}”)` : ""}</span>}
              </p>
              <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
                <dt className="text-jh-mute"><label htmlFor="invite-company">{tx("adding.invite.company")}</label></dt>
                <dd><input id="invite-company" className="field h-9 py-0" value={company} onChange={(e) => { setCompany(e.target.value); setPicked(null); }} placeholder={tx("adding.invite.not-found-in-the-text-type")} /></dd>
                {analysis.signals.date && <><dt className="text-jh-mute">{tx("adding.invite.date")}</dt><dd className="text-jh-ink">{analysis.signals.date}</dd></>}
                {analysis.signals.platform && <><dt className="text-jh-mute">{tx("adding.invite.platform")}</dt><dd className="text-jh-ink">{analysis.signals.platform}{analysis.signals.isAIInterviewer ? ` ${tx("adding.invite.an-ai-interviewer")}` : ""}</dd></>}
                {analysis.signals.interviewer && <><dt className="text-jh-mute">{tx("adding.invite.interviewer")}</dt><dd className="text-jh-ink">{analysis.signals.interviewer}</dd></>}
                {analysis.signals.reqId && <><dt className="text-jh-mute">{tx("adding.invite.req-id")}</dt><dd className="font-mono text-jh-ink">{analysis.signals.reqId}</dd></>}
              </dl>
              {analysis.constraints.length > 0 && <p className="flex flex-wrap gap-1.5">{analysis.constraints.map((c) => <span key={c.key} className="rounded-full border border-jh-line px-2 py-0.5 font-mono text-xs text-jh-body" title={c.detail}>{c.tag}</span>)}</p>}

              <div className="space-y-2">
                <p className="section-label">{tx("adding.invite.which-application")}</p>
                {candidates.length === 0 ? <p className="text-sm text-jh-mute">{tx("adding.invite.no-application-at")}{" "}{company.trim() || tx("adding.invite.that-company")}{" "}{tx("adding.invite.on-your-tracker")}</p> : (
                  <ul className="space-y-1">
                    {candidates.map((c) => {
                      const app = appOf(c.appNumber);
                      return (
                        <li key={c.appNumber}>
                          <label className="flex items-center gap-3 rounded-sm px-2 py-1.5 text-sm hover:bg-jh-mist">
                            <input type="radio" name="invite-target" checked={picked === c.appNumber} onChange={() => setPicked(c.appNumber)} />
                            <span className="min-w-0 flex-1 truncate"><span className="text-jh-ink">{c.company}</span> <span className="text-jh-mute">— {c.role} · {c.status}</span></span>
                            {app && typeof app.reportNum === "number" && <span className="font-mono text-xs text-jh-mute">{fmtReportNum(app.reportNum)}</span>}
                            {app && <Link href={appHref(app.id)} className="quiet text-xs">{tx("adding.invite.open")}</Link>}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {gate?.error && candidates.length > 0 && !gate.target && <p className="text-xs text-jh-mute">{candidates.length > 1 ? tx("adding.invite.several-applications-match-pick-the-one") : tx("adding.invite.not-clear-enough-to-pick-for")}</p>}
              </div>

              {to && (
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => void apply()} disabled={!target || busy || appOf(target.appNumber)?.state === to} className="btn-primary btn-sm">
                    {busy ? tx("adding.invite.moving") : tx("adding.invite.move-to", { to: STATE_LABEL[to] })}
                  </button>
                  {target && ["rejected", "discarded", "skip"].includes(appOf(target.appNumber)?.state ?? "") && to === "interview" && <span className="text-xs text-jh-mute">{tx("adding.invite.this-reopens-a-closed-application")}</span>}
                </div>
              )}
              {done && <p role="status" className="flex items-center gap-1.5 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> {done}</p>}

              {draft && !draft.skipped && draft.body && (
                <div className="space-y-2 rounded-sm border border-jh-line p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="section-label">{tx("adding.invite.before-the-interview-a-clarification-email")}</p>
                    <button type="button" onClick={() => { void navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`).then(() => setCopied(true)); }} className="quiet inline-flex items-center gap-1 text-xs">{copied ? <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />} {copied ? tx("adding.invite.copied") : tx("adding.invite.copy")}</button>
                  </div>
                  <p className="text-sm font-medium text-jh-ink">{draft.subject}</p>
                  <pre className="whitespace-pre-wrap font-body text-sm text-jh-body">{draft.body}</pre>
                </div>
              )}
              {draft?.skipped && draft.skipReason && <p className="text-xs text-jh-mute">{tx("adding.invite.no-clarification-email", { reason: draft.skipReason })}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

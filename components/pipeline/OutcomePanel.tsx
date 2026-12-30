"use client";

import { useState } from "react";
import { arrayUnion } from "firebase/firestore";
import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import { OUTCOME_MAP, OUTCOME_TYPES, type OutcomeEntry, type OutcomeType } from "@/lib/pipeline/calibrate";
import { STATE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import { Mono, SectionHeading, fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

// career-ops' outcome mode on the row: record what happened — the outcome, the stage reached, the feedback word for
// word — append it to the journal (never rewrite an entry) and sync the status by outcome.md's mapping. The kit stays
// on the row, so there is nothing to archive. Calibration (Analytics) reads the journal back.
// `types` limits what can be recorded (Close the deal › Go / No-go: the three ways an offer ends); the first is preselected.
export default function OutcomePanel({ app, pipeline, types = OUTCOME_TYPES }: { app: Application; pipeline: Pipeline; types?: readonly OutcomeType[] }) {
  const tx = useText(BOARD_TEXT);
  const [type, setType] = useState<OutcomeType>(types[0]);
  const [ended, setEnded] = useState<ApplicationState>("interview");
  const [stage, setStage] = useState("");
  const [feedback, setFeedback] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const journal = [...(app.outcomes ?? [])].reverse();
  const target: ApplicationState = type === "interview_only" ? ended : OUTCOME_MAP[type].state;

  async function record(e: React.FormEvent) {
    e.preventDefault();
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try {
      const entry: OutcomeEntry = { at: pipeline.today, type, ...(stage.trim() ? { stage: stage.trim() } : {}), ...(feedback.trim() ? { feedback: feedback.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
      const patch: Record<string, unknown> = { outcomes: arrayUnion(entry) };
      if (target !== app.state) {
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: app.id, from: app.state, to: target, at: pipeline.today, source: "web", note: `Outcome: ${OUTCOME_MAP[type].note}${stage.trim() ? ` — ${stage.trim()}` : ""}` });
        Object.assign(patch, { state: target, stateAt: pipeline.today });
      }
      await patchDoc(paths.application(pipeline.uid, app.id), patch);
      setStage(""); setFeedback(""); setNote("");
    } catch (err) { setError(err instanceof Error ? err.message : "Couldn't record the outcome."); }
    finally { setBusy(false); }
  }

  return (
    <section id="outcome" className="space-y-3" aria-label="Outcome">
      <SectionHeading count={journal.length || undefined}>{tx("board.outcome.outcome")}</SectionHeading>
      <form onSubmit={record} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="oc-type">{tx("board.outcome.what-happened")}</label>
            <select id="oc-type" className="field h-11 py-0" value={type} onChange={(e) => setType(e.target.value as OutcomeType)}>
              {types.map((t) => <option key={t} value={t}>{OUTCOME_MAP[t].label}</option>)}
            </select>
            <p className="mt-1 text-xs text-jh-mute">{tx("board.outcome.status-becomes")}{" "}<span className="text-jh-ink">{STATE_LABEL[target]}</span>{target === app.state ? ` ${tx("board.outcome.no-change")}` : ""}.</p>
          </div>
          {type === "interview_only" ? (
            <div>
              <label className="label" htmlFor="oc-ended">{tx("board.outcome.the-process")}</label>
              <select id="oc-ended" className="field h-11 py-0" value={ended} onChange={(e) => setEnded(e.target.value as ApplicationState)}>
                <option value="interview">{tx("board.outcome.still-open")}</option>
                <option value="rejected">{tx("board.outcome.ended-they-said-no")}</option>
                <option value="discarded">{tx("board.outcome.ended-i-withdrew")}</option>
              </select>
            </div>
          ) : (
            <div><label className="label" htmlFor="oc-stage">{tx("board.outcome.stage-reached")}{" "}<span className="font-normal text-jh-mute">{tx("board.outcome.optional")}</span></label><input id="oc-stage" className="field h-11 py-0" value={stage} onChange={(e) => setStage(e.target.value)} placeholder={tx("board.outcome.tech-screen-system-design-final-round")} /></div>
          )}
        </div>
        <div>
          <label className="label" htmlFor="oc-fb">{tx("board.outcome.feedback-word-for-word")}{" "}<span className="font-normal text-jh-mute">{tx("board.outcome.optional")}</span></label>
          <textarea id="oc-fb" className="field" rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder={tx("board.outcome.paste-exactly-what-the-recruiter-or")} />
        </div>
        <div><label className="label" htmlFor="oc-note">Note <span className="font-normal text-jh-mute">{tx("board.outcome.optional")}</span></label><input id="oc-note" className="field h-11 py-0" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        <div className="flex justify-end"><button type="submit" disabled={busy} className="btn-secondary btn-sm">{busy ? tx("board.outcome.recording") : tx("board.outcome.record-outcome")}</button></div>
      </form>
      {journal.length > 0 && (
        <ol className="rows">
          {journal.map((o, i) => (
            <li key={`${o.at}-${i}`} className="row grid-cols-[5.5rem_minmax(0,1fr)]">
              <Mono className="pt-1">{fmtDate(o.at)}</Mono>
              <span className="min-w-0 text-sm">
                <span className="font-semibold text-jh-ink">{OUTCOME_MAP[o.type]?.label ?? o.type}</span>{o.stage ? <span className="text-jh-mute"> · {o.stage}</span> : null}
                {o.feedback && <blockquote className="mt-1 border-l-2 border-jh-line pl-2 text-jh-mute">{o.feedback}</blockquote>}
                {o.note && <span className="block text-jh-mute">{o.note}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

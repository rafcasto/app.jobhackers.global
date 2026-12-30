"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmBand, SheetInline } from "@/components/tracker/Sheet";
import ResearchSheet from "@/components/pipeline/kit/ResearchSheet";
import { usePipeline, type Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { kitSkipNote, markSkip } from "@/lib/pipeline/skip";
import { isPitch } from "@/lib/pipeline/pitch";
import { markPitchSent } from "@/lib/pipeline/pitchWrites";
import KitPage from "./KitPage";
import FillFormPanel from "./FillFormPanel";
import OutreachStep from "./OutreachStep";
import CvStep from "./CvStep";
import StepSubmenu from "./StepSubmenu";
import CoverSheet from "@/components/pipeline/kit/CoverSheet";
import type { FlowStep } from "@/lib/flow/steps";
import { useFlowParams } from "./useFlowParams";
import { useText } from "@/components/text/TextProvider";
import { APPLY_TEXT } from "@/lib/text/apply";

// Find & Apply › Apply › Application kit: evaluated roles with a kit draft (lib/flow/steps.ts), one step at a time. ?run=research
// (from Evaluate's Start application →) opens Company research here, the same sheet as /pipeline/[id]/kit/research;
// once it's saved the role is in the kit. ?run=fill opens the browser extension's form filler (career-ops' apply) for
// the picked role. "I applied" is the existing apply checklist's own write.
export default function ApplyView() {
  const tx = useText(APPLY_TEXT);
  const p = usePipeline();
  const router = useRouter();
  const { params, hrefWith } = useFlowParams();
  const running = params.get("run") === "research";
  // ?run=fill (Fill & submit's "Fill the form for me") opens the extension hand-off in place of the step's tools.
  const filling = params.get("run") === "fill";
  const wanted = params.get("id");
  // The role whose first draft runs stays listed (and picked) until it's saved — or the run is closed.
  const include = running && wanted && p.applications.some((a) => a.id === wanted && a.state === "evaluated") ? wanted : null;
  return (
    <KitPage page="apply" pickerTitle={tx("apply.applying-to")} include={include}
      empty={{ title: tx("apply.no-role-picked-yet"), body: tx("apply.choose-start-application-on-an-evaluated"), action: <Link href="/evaluate" className="fl-btn-primary">{tx("apply.go-to-evaluate")}</Link> }}
      focusExtra={(app, pipeline) => <SkipLink app={app} pipeline={pipeline} />}
      // Every step opens its tools in the page: Tailor outreach and Tailor CV as a submenu of three, the cover letter and
      // the form filler as the step's one tool. A pitch's Fill & submit keeps its list of links.
      stepBody={(app, pipeline, step, num) => <StepBody key={`${app.id}:${step.key}`} app={app} pipeline={pipeline} step={step} num={num} />}
      override={(app, pipeline) => running && app.id === wanted ? <SheetInline><ResearchSheet app={app} pipeline={pipeline} onClose={() => router.replace(hrefWith({ run: null }))} /></SheetInline>
        : filling && app.id === wanted && !isPitch(app) ? <FillFormPanel app={app} onClose={() => router.replace(hrefWith({ run: null }))} /> : null}
      final={(app) => isPitch(app) ? <PitchSent app={app} pipeline={p} /> : <Link href={appHref(app.id, "apply")} className="fl-btn-primary">{tx("apply.i-applied")}</Link>} />
  );
}

const noop = () => {};
const COVER_TOOLS = [{ key: "cover", label: "Cover letter", body: "One press, then 350–420 words from your CV." }] as const;
const FILL_TOOLS = [{ key: "fill", label: "Fill the form for me", body: "The extension fills the form in your own tab." }] as const;

function StepBody({ app, pipeline, step, num }: { app: Application; pipeline: Pipeline; step: FlowStep; num: number }) {
  const tx = useText(APPLY_TEXT);
  const head = { app, pipeline, num, heading: step.heading ?? step.label, intro: step.intro };
  if (step.key === "outreach") return <OutreachStep {...head} />;
  if (step.key === "cv") return <CvStep {...head} />;
  if (step.key === "cover") return (
    <StepSubmenu num={num} heading={head.heading} intro={step.intro} tools={COVER_TOOLS} current="cover" status={{ cover: app.coverLetter ? { text: "Drafted", done: true } : { text: "Not started", done: false } }}>
      <SheetInline fixed><CoverSheet app={app} pipeline={pipeline} onClose={noop} /></SheetInline>
    </StepSubmenu>
  );
  if (step.key === "submit" && !isPitch(app)) return (
    <StepSubmenu num={num} heading={head.heading} intro={step.intro} tools={FILL_TOOLS} current="fill">
      <FillFormPanel app={app} />
      <p className="mt-3 text-xs text-jh-mute">{tx("apply.filling-it-by-hand")}{" "}<Link href={appHref(app.id, "kit", "answers")} className="font-semibold text-jh-body hover:text-jh-ink">{tx("apply.draft-the-form-answers")}</Link>{" "}{tx("apply.or-open-the")}{" "}<Link href={appHref(app.id, "apply")} className="font-semibold text-jh-body hover:text-jh-ink">{tx("apply.apply-checklist")}</Link>{tx("apply.what-you-fill-in-is-saved")}{" "}<Link href="/answers" className="font-semibold text-jh-body hover:text-jh-ink">{tx("apply.answer-library")}</Link>{" "}{tx("apply.for-the-next-form")}</p>
    </StepSubmenu>
  );
  return null;
}

/** "I sent the pitch" → Speculative (career-ops' gambit Step 9). Not Applied; the role leaves the kit once it's sent. */
function PitchSent({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const tx = useText(APPLY_TEXT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function sent() {
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try { if (!(await markPitchSent(pipeline.uid, app, pipeline.today))) setError("Only an Evaluated pitch can be marked sent."); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); }
    finally { setBusy(false); }
  }
  return (
    <span className="flex flex-col items-end gap-1">
      <button type="button" onClick={() => void sent()} disabled={busy || !pipeline.uid} className="fl-btn-primary">{busy ? tx("apply.saving") : tx("apply.i-sent-the-pitch")}</button>
      {error && <span role="alert" className="text-xs text-jh-red">{error}</span>}
    </span>
  );
}

function SkipLink({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const tx = useText(APPLY_TEXT);
  const [skipping, setSkipping] = useState(false);
  const [busy, setBusy] = useState(false);
  async function skip() {
    if (!pipeline.uid) return;
    setBusy(true);
    try { await markSkip(pipeline.uid, app, pipeline.today, kitSkipNote(app.score)); } finally { setBusy(false); setSkipping(false); }
  }
  return skipping
    ? <ConfirmBand text={tx("apply.mark-as-skip-you-can-change", { company: app.company })} confirmLabel={tx("apply.mark-as-skip")} cancelLabel={tx("apply.keep-it")} onConfirm={skip} onCancel={() => setSkipping(false)} busy={busy} />
    : <button type="button" onClick={() => setSkipping(true)} disabled={busy || !pipeline.uid} className="fl-link pl-0">{tx("apply.skip-this-role")}</button>;
}

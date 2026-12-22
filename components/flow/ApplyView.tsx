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
import { useFlowParams } from "./useFlowParams";

// 02 Find & Apply › Apply › Application kit: evaluated roles with a kit draft (lib/flow/steps.ts), one step at a time. ?run=research
// (from Evaluate's Start application →) opens Company research here, the same sheet as /pipeline/[id]/kit/research;
// once it's saved the role is in the kit. ?run=fill opens the browser extension's form filler (career-ops' apply) for
// the picked role. "I applied" is the existing apply checklist's own write.
export default function ApplyView() {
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
    <KitPage page="apply" pickerTitle="Applying to" include={include}
      empty={{ title: "No role picked yet", body: "Choose Start application → on an evaluated role.", action: <Link href="/evaluate" className="fl-btn-primary">Go to Evaluate</Link> }}
      focusExtra={(app, pipeline) => <SkipLink app={app} pipeline={pipeline} />}
      // Tailor outreach is a submenu, not a list of links: Company research · People research · Email outreach, each open in the page.
      stepBody={(app, pipeline, step, num) => step.key === "outreach" ? <OutreachStep key={app.id} app={app} pipeline={pipeline} num={num} heading={step.heading ?? step.label} intro={step.intro} /> : null}
      override={(app, pipeline) => running && app.id === wanted ? <SheetInline><ResearchSheet app={app} pipeline={pipeline} onClose={() => router.replace(hrefWith({ run: null }))} /></SheetInline>
        : filling && app.id === wanted && !isPitch(app) ? <FillFormPanel app={app} onClose={() => router.replace(hrefWith({ run: null }))} /> : null}
      final={(app) => isPitch(app) ? <PitchSent app={app} pipeline={p} /> : <Link href={appHref(app.id, "apply")} className="fl-btn-primary">I applied →</Link>} />
  );
}

/** "I sent the pitch" → Speculative (career-ops' gambit Step 9). Not Applied; the role leaves the kit once it's sent. */
function PitchSent({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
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
      <button type="button" onClick={() => void sent()} disabled={busy || !pipeline.uid} className="fl-btn-primary">{busy ? "Saving…" : "I sent the pitch"}</button>
      {error && <span role="alert" className="text-xs text-jh-red">{error}</span>}
    </span>
  );
}

function SkipLink({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const [skipping, setSkipping] = useState(false);
  const [busy, setBusy] = useState(false);
  async function skip() {
    if (!pipeline.uid) return;
    setBusy(true);
    try { await markSkip(pipeline.uid, app, pipeline.today, kitSkipNote(app.score)); } finally { setBusy(false); setSkipping(false); }
  }
  return skipping
    ? <ConfirmBand text={`Mark ${app.company} as Skip? You can change the status later.`} confirmLabel="Mark as Skip" cancelLabel="Keep it" onConfirm={skip} onCancel={() => setSkipping(false)} busy={busy} />
    : <button type="button" onClick={() => setSkipping(true)} disabled={busy || !pipeline.uid} className="fl-link pl-0">Skip this role</button>;
}

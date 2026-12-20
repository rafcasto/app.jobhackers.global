"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/shell/PageHeader";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { ConfirmBand, SheetInline } from "@/components/tracker/Sheet";
import { EmptyState, StatePill } from "@/components/pipeline/shared";
import ResearchSheet from "@/components/pipeline/kit/ResearchSheet";
import { usePipeline, type Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { kitSkipNote, markSkip } from "@/lib/pipeline/skip";
import { currentStep, flowPage, pickRows, resolveTool } from "@/lib/flow/steps";
import AppPicker from "./AppPicker";
import StepStrip from "./StepStrip";
import StepTools from "./StepTools";
import NextStep from "./NextStep";
import { useFlowParams } from "./useFlowParams";

const PAGE = flowPage("apply");

// 02 Apply › Application kit: evaluated roles with a kit draft (lib/flow/steps.ts), one step at a time. Each tool opens
// the existing panel on the application page. ?run=research (from Evaluate's Start application →) opens Company
// research here, the same sheet as /pipeline/[id]/kit/research; once it's saved the role is in the kit. "I applied" is
// the existing apply checklist's own write — this page writes no status.
export default function ApplyView() {
  const p = usePipeline();
  const router = useRouter();
  const { params, hrefWith } = useFlowParams();
  const running = params.get("run") === "research";
  const wanted = params.get("id");
  // The role whose first draft runs stays listed (and picked) until it's saved — or the run is closed.
  const include = running && wanted && p.applications.some((a) => a.id === wanted && a.state === "evaluated") ? wanted : null;
  const rows = pickRows(p.applications, PAGE.picker!, include);
  const app = rows.find((a) => a.id === wanted) ?? rows[0] ?? null;
  const step = currentStep(PAGE.steps, params.get("step"))!;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Apply" title="Application kit" intro="Tailor and send, one step at a time. Everything here is a draft you copy out." />
      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : !app ? (
        <div className="card p-6"><EmptyState title="No role picked yet" body="Choose Start application → on an evaluated role." action={<Link href="/evaluate" className="btn-secondary btn-sm">Go to Evaluate</Link>} /></div>
      ) : (<>
        <StepStrip steps={PAGE.steps} label="Application kit steps" />
        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <AppPicker applications={p.applications} picker={PAGE.picker!} include={include} title="Applying to"
            empty={{ title: "Nothing started", body: "Start an application from Evaluate." }} />
          <div className="min-w-0 space-y-6">
            <Focus app={app} pipeline={p} />
            {running && app.id === wanted ? (
              <SheetInline><ResearchSheet app={app} pipeline={p} onClose={() => router.replace(hrefWith({ run: null }))} /></SheetInline>
            ) : (<>
              <StepTools heading={step.label} intro={step.intro} tools={step.tools.map((t) => resolveTool(t, app.id))} />
              <NextStep steps={PAGE.steps} final={<Link href={appHref(app.id, "apply")} className="btn-primary btn-sm">I applied →</Link>} />
            </>)}
          </div>
        </div>
      </>)}
    </div>
  );
}

function Focus({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const [skipping, setSkipping] = useState(false);
  const [busy, setBusy] = useState(false);
  async function skip() {
    if (!pipeline.uid) return;
    setBusy(true);
    try { await markSkip(pipeline.uid, app, pipeline.today, kitSkipNote(app.score)); } finally { setBusy(false); setSkipping(false); }
  }
  return (
    <section className="card space-y-3 p-5" aria-label="Focus">
      <div className="flex items-start gap-3">
        <CompanyLogo name={app.company} size={32} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight">{app.company}</h2>
          <p className="text-sm text-jh-mute">{app.role} · score <span className="font-mono tabular-nums text-jh-ink">{typeof app.score === "number" ? app.score.toFixed(1) : "—"}</span>/5</p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm">
            <Link href={appHref(app.id, "evaluation")} className="quiet">Open evaluation →</Link>
            <button type="button" onClick={() => setSkipping(true)} disabled={busy || !pipeline.uid} className="quiet">Skip</button>
          </p>
        </div>
        <StatePill state={app.state} />
      </div>
      {skipping && <ConfirmBand text={`Mark ${app.company} as Skip? You can change the status later.`} confirmLabel="Mark as Skip" cancelLabel="Keep it" onConfirm={skip} onCancel={() => setSkipping(false)} busy={busy} />}
    </section>
  );
}

"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import PageHeader from "@/components/shell/PageHeader";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { EmptyState, StatePill } from "@/components/pipeline/shared";
import { usePipeline, type Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { currentStep, flowPage, pickRows, resolveTool, stepsFor, type FlowPageKey } from "@/lib/flow/steps";
import AppPicker from "./AppPicker";
import StepStrip from "./StepStrip";
import StepTools from "./StepTools";
import NextStep from "./NextStep";
import { useFlowParams } from "./useFlowParams";

// One flow page with steps (Application kit, Interview kit, Close the deal): the step strip, the picker on the left,
// then the picked role's focus card, the current step's tools and Next. Every tool opens an existing panel or route;
// the page itself writes nothing. Callers sit inside <Suspense> (search params).
export default function KitPage({ page, eyebrow, intro, pickerTitle, empty, include = null, focusExtra, override, final }: {
  page: FlowPageKey; eyebrow: string; intro: string; pickerTitle: string;
  empty: { title: string; body: string; action?: ReactNode };
  /** Keep this id listed even when the picker's filter drops it. */
  include?: string | null;
  /** Under the focus card's links: a Skip, a note. */
  focusExtra?: (app: Application, pipeline: Pipeline) => ReactNode;
  /** Shown instead of the step's tools (Apply: the Company research run). */
  override?: (app: Application, pipeline: Pipeline) => ReactNode;
  /** The last step's final action. */
  final: (app: Application) => ReactNode;
}) {
  const p = usePipeline();
  const { params } = useFlowParams();
  const def = flowPage(page);
  const rows = pickRows(p.applications, def.picker!, include);
  const app = rows.find((a) => a.id === params.get("id")) ?? rows[0] ?? null;
  const steps = stepsFor(def, app);
  const step = currentStep(steps, params.get("step"))!;
  const instead = app && override?.(app, p);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={eyebrow} title={def.label} intro={intro} />
      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : !app ? (
        <div className="card p-6"><EmptyState {...empty} /></div>
      ) : (<>
        <StepStrip steps={steps} label={`${def.label} steps`} />
        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <AppPicker applications={p.applications} picker={def.picker!} include={include} title={pickerTitle} empty={empty} />
          <div className="min-w-0 space-y-6">
            <section className="card space-y-3 p-5" aria-label="Focus">
              <div className="flex items-start gap-3">
                <CompanyLogo name={app.company} size={32} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg leading-tight">{app.company}</h2>
                  <p className="text-sm text-jh-mute">{app.role} · score <span className="font-mono tabular-nums text-jh-ink">{typeof app.score === "number" ? app.score.toFixed(1) : "—"}</span>/5</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-sm"><Link href={appHref(app.id, "evaluation")} className="quiet">Open evaluation →</Link></p>
                </div>
                <StatePill state={app.state} />
              </div>
              {focusExtra?.(app, p)}
            </section>
            {instead || (<>
              <StepTools heading={step.label} intro={step.intro} tools={step.tools.map((t) => resolveTool(t, app.id))} />
              <NextStep steps={steps} final={final(app)} />
            </>)}
          </div>
        </div>
      </>)}
    </div>
  );
}

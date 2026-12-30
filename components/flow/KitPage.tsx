"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import PageHeader from "@/components/shell/PageHeader";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { StatePill } from "@/components/pipeline/shared";
import { usePipeline, type Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { currentStep, flowCrumb, flowPage, pickRows, resolveTool, stepsFor, type FlowPageKey, type FlowStep } from "@/lib/flow/steps";
import { useSay, useText } from "@/components/text/TextProvider";
import { sayFlowPage, sayStep } from "@/lib/text/steps";
import AppPicker from "./AppPicker";
import StepStrip from "./StepStrip";
import StepTools from "./StepTools";
import NextStep from "./NextStep";
import { useFlowParams } from "./useFlowParams";
import { APPLY_TEXT } from "@/lib/text/apply";

// One flow page with steps (Application kit, Interview kit, Close the deal), laid out as ux-mockup/flow.html draws it:
// the crumb and title, the step strip, the picker on the left, then the picked role's focus card, the current step's
// tools and Next. Every tool opens an existing panel or route; the page itself writes nothing. Callers sit inside
// <Suspense> (search params).
export default function KitPage({ page, pickerTitle, empty, include = null, focusExtra, override, stepBody, stepNote, final }: {
  page: FlowPageKey; pickerTitle: string;
  empty: { title: string; body: string; action?: ReactNode };
  /** Keep this id listed even when the picker's filter drops it. */
  include?: string | null;
  /** Under the focus card's links: a Skip, a note. */
  focusExtra?: (app: Application, pipeline: Pipeline) => ReactNode;
  /** Shown instead of the step's tools (Apply: the Company research run). */
  override?: (app: Application, pipeline: Pipeline) => ReactNode;
  /** A step's own body in place of its tool list (Apply: Tailor outreach's submenu). Next stays under it. Null: the list. */
  stepBody?: (app: Application, pipeline: Pipeline, step: FlowStep, num: number) => ReactNode;
  /** A line under the step's tools (Close: which status each outcome sets). */
  stepNote?: (step: FlowStep) => ReactNode;
  /** The last step's final action. */
  final: (app: Application) => ReactNode;
}) {
  const tx = useText(APPLY_TEXT);
  const p = usePipeline();
  const { params } = useFlowParams();
  const say = useSay();
  const def = sayFlowPage(flowPage(page), say);
  const rows = pickRows(p.applications, def.picker!, include);
  const app = rows.find((a) => a.id === params.get("id")) ?? rows[0] ?? null;
  const steps = stepsFor(def, app).map((s) => sayStep(page, s, say));
  const step = currentStep(steps, params.get("step"))!;
  const instead = app && override?.(app, p);
  const body = app && !instead ? stepBody?.(app, p, step, steps.indexOf(step) + 1) : null;
  return (
    <div className="max-w-[960px]">
      <PageHeader eyebrow={flowCrumb(page, app ? step.label : undefined)} title={def.label} />
      {p.loading ? <p className="mt-6 animate-pulse text-sm text-jh-mute">{tx("apply.kit.loading")}</p> : !app ? (
        <div className="fl-empty mt-6">
          <p className="font-display text-sm font-semibold text-jh-ink">{empty.title}</p>
          <p className="mt-1 text-xs">{empty.body}</p>
          {empty.action && <div className="mt-4 flex justify-center">{empty.action}</div>}
        </div>
      ) : (<>
        <div className="my-6"><StepStrip steps={steps} label={tx("apply.kit.steps", { label: def.label })} /></div>
        <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <AppPicker applications={p.applications} picker={def.picker!} include={include} title={pickerTitle} />
          <div className="min-w-0">
            <section className="card space-y-3 p-4" aria-label="Focus">
              <div className="flex items-center gap-3">
                <CompanyLogo name={app.company} size={40} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold leading-tight md:text-base">{app.company}</h2>
                  <p className="text-xs text-jh-mute">{app.role} · score <span className="font-mono tabular-nums">{typeof app.score === "number" ? app.score.toFixed(1) : "—"}</span>/5</p>
                  <Link href={appHref(app.id, "evaluation")} className="fl-link pl-0">{tx("apply.kit.open-evaluation")}</Link>
                </div>
                <StatePill state={app.state} />
              </div>
              {focusExtra?.(app, p)}
            </section>
            {instead ? <div className="mt-6">{instead}</div> : (<>
              <div className="mt-6">
                {body ?? <StepTools num={steps.indexOf(step) + 1} heading={step.heading ?? step.label} intro={step.intro} tools={step.tools.map((t) => resolveTool(t, app.id))} />}
                {stepNote?.(step)}
              </div>
              <NextStep steps={steps} final={final(app)} />
            </>)}
          </div>
        </div>
      </>)}
    </div>
  );
}

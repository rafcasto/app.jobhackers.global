"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SheetInline } from "@/components/tracker/Sheet";
import SalaryGapSheet from "@/components/pipeline/kit/SalaryGapSheet";
import OfferPrepSheet from "@/components/pipeline/kit/OfferPrepSheet";
import OutcomePanel from "@/components/pipeline/OutcomePanel";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import type { FlowStep } from "@/lib/flow/steps";
import { CONTRACT_TOOLS, DECIDE_TOOLS, DECISIONS, NEGOTIATE_TOOLS, contractStatus, decideStatus, negotiateStatus } from "@/lib/flow/close";
import StepSubmenu from "./StepSubmenu";
import { useFlowParams } from "./useFlowParams";

const noop = () => {};
interface StepProps { app: Application; pipeline: Pipeline; num: number; heading: string; intro?: string }

// Close the deal's three steps, each open in the page the way the Application kit's and the Interview kit's are
// (StepSubmenu): one tool per step, its standing beside the heading. The tools are the ones the application page opens,
// so a step never sends you there and back.
export default function CloseStep({ step, ...p }: Omit<StepProps, "heading" | "intro"> & { step: FlowStep }) {
  const props = { ...p, heading: step.heading ?? step.label, intro: step.intro };
  if (step.key === "negotiate") return (
    <StepSubmenu num={p.num} heading={props.heading} intro={props.intro} tools={NEGOTIATE_TOOLS} current="salary-gap" status={{ "salary-gap": negotiateStatus(p.app) }}>
      <SheetInline fixed><SalaryGapSheet app={p.app} pipeline={p.pipeline} onClose={noop} /></SheetInline>
    </StepSubmenu>
  );
  if (step.key === "contract") return (
    <StepSubmenu num={p.num} heading={props.heading} intro={props.intro} tools={CONTRACT_TOOLS} current="offer" status={{ offer: contractStatus(p.app) }}>
      <SheetInline fixed><OfferPrepSheet app={p.app} pipeline={p.pipeline} onClose={noop} /></SheetInline>
    </StepSubmenu>
  );
  if (step.key === "gonogo") return <DecideStep {...props} />;
  return null;
}

function DecideStep({ app, pipeline, num, heading, intro }: StepProps) {
  const router = useRouter();
  const { params, hrefWith } = useFlowParams();
  const pinned = params.get("id") === app.id;
  const href = hrefWith({ id: app.id });
  // The first offer is picked without ?id=. Name it in the URL, so the role stays in view once its decision moves it
  // out of Offer (CloseView keeps a decided ?id= listed).
  useEffect(() => { if (!pinned) router.replace(href, { scroll: false }); }, [pinned, href, router]);
  return (
    <StepSubmenu num={num} heading={heading} intro={intro} tools={DECIDE_TOOLS} current="outcome" status={{ outcome: decideStatus(app) }}>
      <div className="card p-4"><OutcomePanel app={app} pipeline={pipeline} types={DECISIONS} /></div>
    </StepSubmenu>
  );
}

"use client";

import { SheetInline } from "@/components/tracker/Sheet";
import InterviewPrepSheet from "@/components/pipeline/kit/InterviewPrepSheet";
import InterviewPlanSheet from "@/components/pipeline/kit/InterviewPlanSheet";
import PracticeSheet from "@/components/pipeline/kit/PracticeSheet";
import DebriefSheet from "@/components/pipeline/kit/DebriefSheet";
import RedFlagSheet from "@/components/pipeline/kit/RedFlagSheet";
import AssessmentsPanel from "@/components/pipeline/AssessmentsPanel";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import type { FlowStep } from "@/lib/flow/steps";
import { DEBRIEF_TOOLS, FLAG_TOOLS, PREP_TOOLS, STORY_TOOLS, debriefStatus, flagStatus, prepStatus, prepTool, storyStatus } from "@/lib/flow/interview";
import StepSubmenu, { TOOL_PARAM } from "./StepSubmenu";
import StoryBankPanel from "./StoryBankPanel";
import { useFlowParams } from "./useFlowParams";

const noop = () => {};
interface StepProps { app: Application; pipeline: Pipeline; num: number; heading: string; intro?: string }

// The Interview kit's four steps, each open in the page the way the Application kit's are (StepSubmenu): Preparation as
// a submenu of four tabs (?tool=), the other three as their one tool with its standing beside the heading. The tools are
// the ones the application page opens, so a step never sends you there and back.
export default function InterviewStep({ step, ...p }: Omit<StepProps, "heading" | "intro"> & { step: FlowStep }) {
  const props = { ...p, heading: step.heading ?? step.label, intro: step.intro };
  if (step.key === "prep") return <PrepStep {...props} />;
  if (step.key === "star") return <StarStep {...props} />;
  if (step.key === "debrief") return (
    <StepSubmenu num={p.num} heading={props.heading} intro={props.intro} tools={DEBRIEF_TOOLS} current="debrief" status={{ debrief: debriefStatus(p.app) }}>
      <SheetInline fixed><DebriefSheet app={p.app} pipeline={p.pipeline} onClose={noop} /></SheetInline>
    </StepSubmenu>
  );
  if (step.key === "flags") return (
    <StepSubmenu num={p.num} heading={props.heading} intro={props.intro} tools={FLAG_TOOLS} current="red-flags" status={{ "red-flags": flagStatus(p.app) }}>
      <SheetInline fixed><RedFlagSheet app={p.app} pipeline={p.pipeline} onClose={noop} /></SheetInline>
    </StepSubmenu>
  );
  return null;
}

function PrepStep({ app, pipeline, num, heading, intro }: StepProps) {
  const { params } = useFlowParams();
  const current = prepTool(params.get(TOOL_PARAM));
  return (
    <StepSubmenu num={num} heading={heading} intro={intro} tools={PREP_TOOLS} current={current} status={prepStatus(app)}>
      {current === "assessments" ? <AssessmentsPanel app={app} pipeline={pipeline} /> : (
        <SheetInline fixed>
          {current === "prep" && <InterviewPrepSheet app={app} pipeline={pipeline} onClose={noop} />}
          {current === "plan" && <InterviewPlanSheet app={app} pipeline={pipeline} onClose={noop} />}
          {current === "practice" && <PracticeSheet app={app} pipeline={pipeline} onClose={noop} />}
        </SheetInline>
      )}
    </StepSubmenu>
  );
}

function StarStep({ app, pipeline, num, heading, intro }: StepProps) {
  const { data: workbook, loading } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const values = workbook?.["story-bank"];
  return (
    <StepSubmenu num={num} heading={heading} intro={intro} tools={STORY_TOOLS} current="stories" status={loading ? undefined : { stories: storyStatus(values?.stories) }}>
      <StoryBankPanel uid={pipeline.uid} values={values} loading={loading} company={app.company} />
    </StepSubmenu>
  );
}

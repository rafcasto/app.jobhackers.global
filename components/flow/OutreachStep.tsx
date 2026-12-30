"use client";

import { SheetInline } from "@/components/tracker/Sheet";
import ResearchSheet from "@/components/pipeline/kit/ResearchSheet";
import EmailSheet from "@/components/pipeline/kit/EmailSheet";
import PeopleResearchPanel from "@/components/pipeline/PeopleResearchPanel";
import { onApplication } from "@/lib/pipeline/contacts";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { OUTREACH_PARAM, OUTREACH_TO_PARAM, OUTREACH_TOOLS, outreachTool, type OutreachToolKey } from "@/lib/flow/outreach";
import StepSubmenu, { type SubmenuStatus } from "./StepSubmenu";
import { useFlowParams } from "./useFlowParams";
import { useText } from "@/components/text/TextProvider";
import { APPLY_TEXT } from "@/lib/text/apply";

const noop = () => {};

// Application kit › Tailor outreach: a submenu of three tools in the order you use them — Company research, People
// research, Outreach — each open in the page (?tool=), so the step never sends you off to the application's own
// page and back. Each tab says where it stands; the tools themselves are the same ones the application page opens.
export default function OutreachStep({ app, pipeline, num, heading, intro }: { app: Application; pipeline: Pipeline; num: number; heading: string; intro?: string }) {
  const tx = useText(APPLY_TEXT);
  const { params, hrefWith } = useFlowParams();
  const current = outreachTool(params.get(OUTREACH_PARAM));
  const linked = pipeline.contacts.filter((c) => onApplication(c, app.id)).length;
  const sent = pipeline.touches.some((t) => t.applicationId === app.id && t.direction === "out");
  const status: Record<OutreachToolKey, SubmenuStatus> = {
    research: app.research ? { text: "Done", done: true } : { text: "Not started", done: false },
    people: linked ? { text: tx("apply.outreach.on-this-role", { number: String(linked) }), done: true } : { text: "No one yet", done: false },
    email: sent ? { text: "Sent", done: true } : app.email ? { text: "Drafted", done: true } : { text: "Not started", done: false },
  };
  return (
    <StepSubmenu num={num} heading={heading} intro={intro} tools={OUTREACH_TOOLS} current={current} status={status}>
      <SheetInline fixed>
        {current === "research" && <ResearchSheet app={app} pipeline={pipeline} onClose={noop} />}
        {current === "people" && <PeopleResearchPanel app={app} pipeline={pipeline} outreachHref={(contactId) => hrefWith({ [OUTREACH_PARAM]: "email", [OUTREACH_TO_PARAM]: contactId })} />}
        {current === "email" && <EmailSheet app={app} pipeline={pipeline} onClose={noop} initialContactId={params.get(OUTREACH_TO_PARAM)} findPeopleHref={hrefWith({ [OUTREACH_PARAM]: "people" })} />}
      </SheetInline>
    </StepSubmenu>
  );
}

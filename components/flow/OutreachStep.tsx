"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { SheetInline } from "@/components/tracker/Sheet";
import ResearchSheet from "@/components/pipeline/kit/ResearchSheet";
import EmailSheet from "@/components/pipeline/kit/EmailSheet";
import PeopleResearchPanel from "@/components/pipeline/PeopleResearchPanel";
import { onApplication } from "@/lib/pipeline/contacts";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { OUTREACH_PARAM, OUTREACH_TOOLS, outreachTool, type OutreachToolKey } from "@/lib/flow/outreach";
import { useFlowParams } from "./useFlowParams";

const noop = () => {};

// Application kit › Tailor outreach: a submenu of three tools in the order you use them — Company research, People
// research, Email outreach — each open in the page (?tool=), so the step never sends you off to the application's own
// page and back. Each tab says where it stands; the tools themselves are the same ones the application page opens.
export default function OutreachStep({ app, pipeline, num, heading, intro }: { app: Application; pipeline: Pipeline; num: number; heading: string; intro?: string }) {
  const { params, hrefWith } = useFlowParams();
  const current = outreachTool(params.get(OUTREACH_PARAM));
  const linked = pipeline.contacts.filter((c) => onApplication(c, app.id)).length;
  const sent = pipeline.touches.some((t) => t.applicationId === app.id && t.direction === "out");
  const status: Record<OutreachToolKey, { text: string; done: boolean }> = {
    research: app.research ? { text: "Done", done: true } : { text: "Not started", done: false },
    people: linked ? { text: `${linked} on this role`, done: true } : { text: "No one yet", done: false },
    email: sent ? { text: "Sent", done: true } : app.email ? { text: "Drafted", done: true } : { text: "Not started", done: false },
  };
  return (
    <section aria-label={heading}>
      <div className={`flex items-baseline gap-2 ${intro ? "mb-1" : "mb-4"}`}>
        <span className="fl-num">{String(num).padStart(2, "0")}</span>
        <h2 className="text-base font-semibold leading-tight md:text-base">{heading}</h2>
      </div>
      {intro && <p className="mb-4 text-sm text-jh-mute">{intro}</p>}
      <nav aria-label={`${heading} tools`} className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
        <ol className="flex min-w-max gap-6 border-b border-jh-line md:min-w-0">
          {OUTREACH_TOOLS.map((t, i) => {
            const on = t.key === current;
            const s = status[t.key];
            return (
              <li key={t.key}>
                <Link href={hrefWith({ [OUTREACH_PARAM]: t.key })} aria-current={on ? "page" : undefined} title={t.body}
                  className={`-mb-px flex flex-col gap-0.5 border-b-2 pb-3 pt-1 transition-colors duration-200 ease-out ${on ? "border-jh-red" : "border-transparent hover:border-jh-line-2"}`}>
                  <span className={`flex items-baseline gap-1.5 font-display text-sm ${on ? "font-semibold text-jh-ink" : "font-medium text-jh-body"}`}>
                    <span className="fl-num">{i + 1}</span>{t.label}
                  </span>
                  <span className={`flex items-center gap-1 text-xs ${s.done ? "text-rb-green-dark" : "text-jh-mute"}`}>
                    {s.done && <Check className="h-3 w-3" strokeWidth={2} aria-hidden />}{s.text}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="mt-6">
        <SheetInline fixed>
          {current === "research" && <ResearchSheet app={app} pipeline={pipeline} onClose={noop} />}
          {current === "people" && <PeopleResearchPanel app={app} pipeline={pipeline} emailHref={hrefWith({ [OUTREACH_PARAM]: "email" })} />}
          {current === "email" && <EmailSheet app={app} pipeline={pipeline} onClose={noop} findPeopleHref={hrefWith({ [OUTREACH_PARAM]: "people" })} />}
        </SheetInline>
      </div>
    </section>
  );
}

"use client";

import Link from "next/link";
import { appHref } from "@/lib/pipeline/routes";
import KitPage from "./KitPage";
import InterviewStep from "./InterviewSteps";
import { useText } from "@/components/text/TextProvider";
import { INTERVIEW_TEXT } from "@/lib/text/interview";

/** The focus card's pointer to where a status moves: this page adds no status control. */
export function MoveItForward({ id }: { id: string }) {
  const tx = useText(INTERVIEW_TEXT);
  return <p className="text-xs text-jh-mute">{tx("interview.move-it-forward-with-the")}{" "}<Link href={appHref(id)} className="link text-xs">{tx("interview.status-select")}</Link>{" "}{tx("interview.or-a-reply-suggestion")}</p>;
}

// Meet & convince › Interview kit: roles that are Responded, Assessment or Interview; prep, stories, debrief, red flags.
export default function InterviewView() {
  const tx = useText(INTERVIEW_TEXT);
  return (
    <KitPage page="interview" pickerTitle={tx("interview.in-conversation")}
      empty={{ title: tx("interview.no-conversations-yet"), body: tx("interview.roles-show-up-here-once-a") }}
      focusExtra={(app) => <MoveItForward id={app.id} />}
      // Every step opens its tools in the page, as the Application kit does: Preparation as a submenu of four, the rest as one tool each.
      stepBody={(app, pipeline, step, num) => <InterviewStep key={`${app.id}:${step.key}`} app={app} pipeline={pipeline} step={step} num={num} />}
      final={() => <Link href="/close" className="fl-btn">{tx("interview.got-an-offer-close-the-deal")}</Link>} />
  );
}

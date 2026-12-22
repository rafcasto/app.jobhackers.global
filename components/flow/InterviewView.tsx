"use client";

import Link from "next/link";
import { appHref } from "@/lib/pipeline/routes";
import KitPage from "./KitPage";
import InterviewStep from "./InterviewSteps";

/** The focus card's pointer to where a status moves: this page adds no status control. */
export const moveItForward = (id: string) => (
  <p className="text-xs text-jh-mute">Move it forward with the <Link href={appHref(id)} className="link text-xs">status select</Link> or a reply suggestion.</p>
);

// 03 Meet & convince › Interview kit: roles that are Responded, Assessment or Interview; prep, stories, debrief, red flags.
export default function InterviewView() {
  return (
    <KitPage page="interview" pickerTitle="In conversation"
      empty={{ title: "No conversations yet", body: "Roles show up here once a company responds." }}
      focusExtra={(app) => moveItForward(app.id)}
      // Every step opens its tools in the page, as the Application kit does: Preparation as a submenu of four, the rest as one tool each.
      stepBody={(app, pipeline, step, num) => <InterviewStep key={`${app.id}:${step.key}`} app={app} pipeline={pipeline} step={step} num={num} />}
      final={() => <Link href="/close" className="fl-btn">Got an offer? Close the deal →</Link>} />
  );
}

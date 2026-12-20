"use client";

import Link from "next/link";
import { appHref } from "@/lib/pipeline/routes";
import KitPage from "./KitPage";

/** The focus card's pointer to where a status moves: this page adds no status control. */
export const moveItForward = (id: string) => (
  <p className="text-sm text-jh-mute">Move it forward with the <Link href={appHref(id)} className="link text-sm">status select</Link> or a reply suggestion.</p>
);

// 03 Meet & convince › Interview kit: roles that are Responded, Assessment or Interview; prep, stories, debrief, red flags.
export default function InterviewView() {
  return (
    <KitPage page="interview" eyebrow="Meet & convince" intro="Prepare, tell your stories, debrief each round." pickerTitle="In conversation"
      empty={{ title: "No conversations yet", body: "Roles show up here once a company responds." }}
      focusExtra={(app) => moveItForward(app.id)}
      final={() => <Link href="/close" className="btn-secondary btn-sm">Got an offer? Close the deal →</Link>} />
  );
}

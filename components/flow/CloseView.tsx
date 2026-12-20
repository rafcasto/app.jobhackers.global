"use client";

import Link from "next/link";
import { appHref } from "@/lib/pipeline/routes";
import { StatePill } from "@/components/pipeline/shared";
import KitPage from "./KitPage";
import { moveItForward } from "./InterviewView";

// 03 Meet & convince › Close the deal: roles at Offer; negotiate, review the contract, then Go / No-go — the application
// page's Outcome panel records it (Hired, Rejected or Discarded). Nothing is written here.
export default function CloseView() {
  return (
    <KitPage page="close" pickerTitle="Offers"
      empty={{ title: "No offers yet", body: "Offers show up here." }}
      focusExtra={(app) => moveItForward(app.id)}
      stepNote={(step) => step.key === "gonogo" ? (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-jh-mute">
          Go → <StatePill state="hired" /> · No-go → <StatePill state="discarded" /> · They said no → <StatePill state="rejected" />
        </p>
      ) : null}
      final={(app) => <Link href={`${appHref(app.id)}#outcome`} className="fl-btn-primary">Decide →</Link>} />
  );
}

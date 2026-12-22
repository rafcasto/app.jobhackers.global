"use client";

import Link from "next/link";
import { appHref } from "@/lib/pipeline/routes";
import { StatePill } from "@/components/pipeline/shared";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { decidedId } from "@/lib/flow/close";
import KitPage from "./KitPage";
import CloseStep from "./CloseSteps";
import { moveItForward } from "./InterviewView";
import { useFlowParams } from "./useFlowParams";

// 03 Meet & convince › Close the deal: roles at Offer; negotiate, review the contract, then Go / No-go. Every step opens
// its tool in the page, as the Application kit and the Interview kit do. Go / No-go is the application page's Outcome
// panel, limited to the three ways an offer ends (Hired, Discarded, Rejected); the role stays in view once it's decided.
export default function CloseView() {
  const p = usePipeline();
  const { params } = useFlowParams();
  return (
    <KitPage page="close" pickerTitle="Offers" include={decidedId(p.applications, params.get("id"))}
      empty={{ title: "No offers yet", body: "Offers show up here." }}
      focusExtra={(app) => moveItForward(app.id)}
      stepBody={(app, pipeline, step, num) => <CloseStep key={`${app.id}:${step.key}`} app={app} pipeline={pipeline} step={step} num={num} />}
      stepNote={(step) => step.key === "gonogo" ? (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-jh-mute">
          Go → <StatePill state="hired" /> · No-go → <StatePill state="discarded" /> · They said no → <StatePill state="rejected" />
        </p>
      ) : null}
      final={(app) => <Link href={appHref(app.id)} className="fl-btn">Open the application →</Link>} />
  );
}

"use client";

import Link from "next/link";
import { appHref } from "@/lib/pipeline/routes";
import KitPage from "./KitPage";
import { moveItForward } from "./InterviewView";

// 03 Meet & convince › Close the deal: roles at Offer; negotiate, review the contract, then Go / No-go — the application
// page's Outcome panel records it (Hired, Rejected or Discarded). Nothing is written here.
export default function CloseView() {
  return (
    <KitPage page="close" eyebrow="Meet & convince" intro="Negotiate, read the contract, then decide." pickerTitle="Offers"
      empty={{ title: "No offers yet", body: "Offers show up here." }}
      focusExtra={(app) => moveItForward(app.id)}
      final={(app) => <Link href={`${appHref(app.id)}#outcome`} className="btn-primary btn-sm">Decide →</Link>} />
  );
}

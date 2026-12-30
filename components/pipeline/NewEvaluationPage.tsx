"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { SheetInline } from "@/components/tracker/Sheet";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import EvaluateSheet from "./EvaluateSheet";
import { appHref } from "@/lib/pipeline/routes";
import { useText } from "@/components/text/TextProvider";
import { ADDING_TEXT } from "@/lib/text/adding";

// A new posting, evaluated in the page's flow. Once the run starts, the page hands over to the new row's own page (the
// sheet there picks the run up), so a run is never left on a page with no row behind it. Cancel goes back to the tracker.
export default function NewEvaluationPage() {
  const tx = useText(ADDING_TEXT);
  const pipeline = usePipeline();
  const router = useRouter();
  // EvaluateSheet calls onSaved, then onClose — the save's destination wins.
  const saved = useRef(false);
  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-jh-mute">
        <Link href="/pipeline" className="quiet">{tx("adding.evaluate.pipeline")}</Link>
        <ChevronRight className="h-3.5 w-3.5 text-jh-mute-2" aria-hidden />
        <span>{tx("adding.evaluate.evaluate-a-posting")}</span>
      </nav>
      <div className="max-w-3xl">
        <SheetInline>
          <EvaluateSheet pipeline={pipeline} onStarted={(id) => { saved.current = true; router.replace(appHref(id, "evaluation", "run")); }} onSaved={(id, next) => { saved.current = true; router.push(next?.autoPdf ? `${appHref(id, "kit", "cv-pdf")}?auto=1` : appHref(id, "evaluation")); }} onClose={() => { if (!saved.current) router.push("/pipeline"); }} />
        </SheetInline>
      </div>
    </div>
  );
}

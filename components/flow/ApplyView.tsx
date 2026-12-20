"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmBand, SheetInline } from "@/components/tracker/Sheet";
import ResearchSheet from "@/components/pipeline/kit/ResearchSheet";
import { usePipeline, type Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { kitSkipNote, markSkip } from "@/lib/pipeline/skip";
import KitPage from "./KitPage";
import { useFlowParams } from "./useFlowParams";

// 02 Apply › Application kit: evaluated roles with a kit draft (lib/flow/steps.ts), one step at a time. ?run=research
// (from Evaluate's Start application →) opens Company research here, the same sheet as /pipeline/[id]/kit/research;
// once it's saved the role is in the kit. "I applied" is the existing apply checklist's own write.
export default function ApplyView() {
  const p = usePipeline();
  const router = useRouter();
  const { params, hrefWith } = useFlowParams();
  const running = params.get("run") === "research";
  const wanted = params.get("id");
  // The role whose first draft runs stays listed (and picked) until it's saved — or the run is closed.
  const include = running && wanted && p.applications.some((a) => a.id === wanted && a.state === "evaluated") ? wanted : null;
  return (
    <KitPage page="apply" eyebrow="Apply" intro="Tailor and send, one step at a time. Everything here is a draft you copy out." pickerTitle="Applying to" include={include}
      empty={{ title: "No role picked yet", body: "Choose Start application → on an evaluated role.", action: <Link href="/evaluate" className="btn-secondary btn-sm">Go to Evaluate</Link> }}
      focusExtra={(app, pipeline) => <SkipLink app={app} pipeline={pipeline} />}
      override={(app, pipeline) => running && app.id === wanted ? <SheetInline><ResearchSheet app={app} pipeline={pipeline} onClose={() => router.replace(hrefWith({ run: null }))} /></SheetInline> : null}
      final={(app) => <Link href={appHref(app.id, "apply")} className="btn-primary btn-sm">I applied →</Link>} />
  );
}

function SkipLink({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const [skipping, setSkipping] = useState(false);
  const [busy, setBusy] = useState(false);
  async function skip() {
    if (!pipeline.uid) return;
    setBusy(true);
    try { await markSkip(pipeline.uid, app, pipeline.today, kitSkipNote(app.score)); } finally { setBusy(false); setSkipping(false); }
  }
  return skipping
    ? <ConfirmBand text={`Mark ${app.company} as Skip? You can change the status later.`} confirmLabel="Mark as Skip" cancelLabel="Keep it" onConfirm={skip} onCancel={() => setSkipping(false)} busy={busy} />
    : <button type="button" onClick={() => setSkipping(true)} disabled={busy || !pipeline.uid} className="quiet text-sm">Skip this role</button>;
}

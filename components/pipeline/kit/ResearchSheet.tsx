"use client";

import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./DraftSheet";

// career-ops' deep: the company along six axes, the sixth being the member's own angle. With web search on
// the server, the research is done and cited; with it off, the output is the prompt to paste elsewhere.
// It runs on the server and saves itself as a new version (lib/server/draftRun.ts): the sheet can be closed meanwhile.
export default function ResearchSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="research" saveKey="research" fileStem="research" runningLabel="Researching…" againLabel="Research again"
      title={`Research — ${app.company}`} eyebrow={`Tracker · ${app.role}`} runLabel="Research the company"
      description="What they build, what moved lately, how engineering works there, what hurts, who they're up against — and your angle, from your own documents. A few web searches; every claim cites its source."
      buildAsk={() => `Research ${app.company} for the member's interview for this role.\n\n${postingContext(app)}`} />
  );
}

"use client";

import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./DraftSheet";
import { KitWord as Word } from "@/components/pipeline/Words";

// career-ops' deep: the company along six axes, the sixth being the member's own angle. With web search on
// the server, the research is done and cited; with it off, the output is the prompt to paste elsewhere.
// It runs on the server and saves itself as a new version (lib/server/draftRun.ts): the sheet can be closed meanwhile.
export default function ResearchSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="research" saveKey="research" fileStem="research" runningLabel="Researching…" againLabel="Research again"
      title={<Word k="kit.research.research" v={{ company: app.company }} />} eyebrow={`Tracker · ${app.role}`} runLabel={<Word k="kit.research.research-the-company" />}
      description={<Word k="kit.research.what-they-build-what-moved-lately" />}
      buildAsk={() => `Research ${app.company} for the member's interview for this role.\n\n${postingContext(app)}`} />
  );
}

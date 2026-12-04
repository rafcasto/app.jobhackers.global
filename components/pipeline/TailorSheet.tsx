"use client";

import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./kit/DraftSheet";

// "Tailor CV": the Master CV, reordered and reworded for this posting — never extended. The notes at the
// end list the JD requirements that were NOT claimed, which is the honest gap list.
export default function TailorSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="tailor-cv" saveKey="tailoredCv" fileStem="cv"
      title={`Tailored CV — ${app.company}`} eyebrow={`Tracker · ${app.role}`} runLabel="Tailor my CV"
      description="Your Master CV, reordered and reworded for this posting. Nothing is added that isn't already in it; the notes at the end say what was left unclaimed."
      buildAsk={() => `Tailor my Master CV for this posting.\n\n${postingContext(app)}`} />
  );
}

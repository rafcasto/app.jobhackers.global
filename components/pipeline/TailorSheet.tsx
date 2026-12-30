"use client";

import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import DraftSheet, { postingContext } from "./kit/DraftSheet";
import { KitWord as Word } from "@/components/pipeline/Words";

// "Tailor CV": your CV, reordered and reworded for this posting — never extended. The notes at the
// end list the JD requirements that were NOT claimed, which is the honest gap list.
export default function TailorSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="tailor-cv" saveKey="tailoredCv" fileStem="cv"
      title={<Word k="kit.tailor.tailored-cv" v={{ company: app.company }} />} eyebrow={`Tracker · ${app.role}`} runLabel={<Word k="kit.tailor.tailor-my-cv" />}
      description={<Word k="kit.tailor.your-cv-reordered-and-reworded-for" />}
      buildAsk={() => `Tailor my CV for this posting.\n\n${postingContext(app)}`} />
  );
}

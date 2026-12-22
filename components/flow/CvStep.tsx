"use client";

import { SheetInline } from "@/components/tracker/Sheet";
import TailorSheet from "@/components/pipeline/TailorSheet";
import PdfSheet from "@/components/pipeline/kit/PdfSheet";
import CvStudioView from "@/components/pipeline/CvStudioView";
import { sourceHash } from "@/lib/pipeline/cvStudio";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { CV_TOOLS, cvTool, type CvToolKey } from "@/lib/flow/cv";
import StepSubmenu, { TOOL_PARAM, type SubmenuStatus } from "./StepSubmenu";
import { useFlowParams } from "./useFlowParams";

const noop = () => {};

// Application kit › Tailor CV: the same submenu as Tailor outreach — Tailored CV, CV PDF, CV Studio — each open in the
// page (?tool=). The tools are the ones the application page opens; the Studio edits the CV the PDF tab builds, so it is
// the last tab, and until that CV exists it says so and points there.
export default function CvStep({ app, pipeline, num, heading, intro }: { app: Application; pipeline: Pipeline; num: number; heading: string; intro?: string }) {
  const { params, hrefWith } = useFlowParams();
  const current = cvTool(params.get(TOOL_PARAM));
  const edited = !!app.cvPayload && !!app.cvStudioEdits && app.cvStudioEdits.sourceHash === sourceHash(app.cvPayload);
  const status: Record<CvToolKey, SubmenuStatus> = {
    tailored: app.tailoredCv ? { text: "Done", done: true } : { text: "Not started", done: false },
    studio: edited ? { text: "Edited", done: true } : app.cvPayload ? { text: "Optional", done: false } : { text: "After the PDF is built", done: false },
    pdf: app.cvPdfAt ? { text: "Downloaded", done: true } : app.cvPayload ? { text: "Built", done: true } : { text: "Not started", done: false },
  };
  const pdfHref = hrefWith({ [TOOL_PARAM]: "pdf" });
  return (
    <StepSubmenu num={num} heading={heading} intro={intro} tools={CV_TOOLS} current={current} status={status}>
      {current === "studio" ? <CvStudioView id={app.id} embedded={{ pdfHref }} /> : (
        <SheetInline fixed>
          {current === "tailored" && <TailorSheet app={app} pipeline={pipeline} onClose={noop} />}
          {current === "pdf" && <PdfSheet app={app} pipeline={pipeline} onClose={noop} studioHref={hrefWith({ [TOOL_PARAM]: "studio" })} />}
        </SheetInline>
      )}
    </StepSubmenu>
  );
}

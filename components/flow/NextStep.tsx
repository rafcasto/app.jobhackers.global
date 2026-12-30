"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useFlowParams } from "./useFlowParams";
import { useText } from "@/components/text/TextProvider";
import { APPLY_TEXT } from "@/lib/text/apply";

// The end of a step: "Next: <label> →" to the following step, or on the last step the final action the page passes in
// (an existing link, e.g. the apply checklist). Secondary by default — the page keeps its one primary button.
export default function NextStep({ steps, final }: { steps: readonly { key: string; label: string }[]; final?: ReactNode }) {
  const tx = useText(APPLY_TEXT);
  const { params, hrefWith } = useFlowParams();
  const at = Math.max(0, steps.findIndex((s) => s.key === params.get("step")));
  const next = steps[at + 1];
  if (!next) return final ? <div className="mt-6 flex justify-end">{final}</div> : null;
  return (
    <div className="mt-6 flex justify-end">
      <Link href={hrefWith({ step: next.key, tool: null })} className="fl-btn">{tx("apply.kit.next", { label: next.label })}</Link>
    </div>
  );
}

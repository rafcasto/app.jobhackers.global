"use client";

import Link from "next/link";
import type { ApplicationState } from "@/lib/pipeline/stages";
import { StatePill } from "@/components/pipeline/shared";
import { useFlowParams } from "./useFlowParams";

export interface StripStep { key: string; label: string; sets?: ApplicationState }

// One page's steps, left to right; the current one comes from ?step= (else the first). A step only shows a status when
// its existing tool sets it (§1 journey map) — the strip itself never writes one. Scrolls sideways on a phone.
export default function StepStrip({ steps, label = "Steps" }: { steps: readonly StripStep[]; label?: string }) {
  const { params, hrefWith } = useFlowParams();
  const current = steps.find((s) => s.key === params.get("step"))?.key ?? steps[0]?.key;
  return (
    <nav aria-label={label} className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <ol className="flex min-w-max overflow-hidden rounded-md border border-jh-line bg-white shadow-jh-1 md:min-w-0">
        {steps.map((s, i) => {
          const on = s.key === current;
          return (
            <li key={s.key} className="min-w-[9rem] flex-1 border-l border-jh-line first:border-l-0">
              <Link href={hrefWith({ step: s.key, tool: null })} aria-current={on ? "step" : undefined}
                className={`flex h-full flex-col gap-0.5 px-4 py-3 transition-colors duration-200 ease-out focus-visible:-outline-offset-4 ${on ? "bg-jh-red-tint shadow-[inset_0_-2px_0_#e12120]" : "hover:bg-jh-mist"}`}>
                <span className="fl-num">{String(i + 1).padStart(2, "0")}</span>
                <span className={`font-display text-sm ${on ? "font-semibold text-jh-ink" : "font-medium text-jh-body"}`}>{s.label}</span>
                {s.sets && <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-jh-mute">→ <StatePill state={s.sets} /></span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

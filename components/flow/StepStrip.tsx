"use client";

import Link from "next/link";
import { STATE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import { useFlowParams } from "./useFlowParams";

export interface StripStep { key: string; label: string; sets?: ApplicationState }

// One page's steps, left to right; the current one comes from ?step= (else the first). A step only shows a status when
// its existing tool sets it (§1 journey map) — the strip itself never writes one. Scrolls sideways on a phone.
export default function StepStrip({ steps, label = "Steps" }: { steps: readonly StripStep[]; label?: string }) {
  const { params, hrefWith } = useFlowParams();
  const current = steps.find((s) => s.key === params.get("step"))?.key ?? steps[0]?.key;
  return (
    <nav aria-label={label} className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <ol className="card flex min-w-max divide-x divide-jh-line overflow-hidden p-0 md:min-w-0">
        {steps.map((s, i) => {
          const on = s.key === current;
          return (
            <li key={s.key} className="min-w-[9rem] flex-1">
              <Link href={hrefWith({ step: s.key })} aria-current={on ? "step" : undefined}
                className={`flex h-full flex-col gap-0.5 px-4 py-3 focus-visible:-outline-offset-4 transition-colors duration-200 ease-out border-b-2 ${on ? "border-jh-red bg-jh-red-soft" : "border-transparent hover:bg-jh-mist"}`}>
                <span className="font-mono text-xs text-jh-mute">{String(i + 1).padStart(2, "0")}</span>
                <span className={`font-display text-sm ${on ? "font-semibold text-jh-ink" : "font-medium text-jh-body"}`}>{s.label}</span>
                {s.sets && <span className="mt-1 text-xs text-jh-mute">→ <span className="pill-neutral whitespace-nowrap">{STATE_LABEL[s.sets]}</span></span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

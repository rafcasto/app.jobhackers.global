"use client";

import Link from "next/link";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { StatePill } from "@/components/pipeline/shared";
import { pickRows, type Picker } from "@/lib/flow/steps";
import type { Application } from "@/lib/pipeline/types";
import { useFlowParams } from "./useFlowParams";
import { useText } from "@/components/text/TextProvider";
import { APPLY_TEXT } from "@/lib/text/apply";

// The left list on a flow page: the pipeline's applications filtered by status (and kit drafts), the selection in ?id=
// (else the first). No new data — a filter over usePipeline().applications.
export default function AppPicker({ applications, picker, title, include }: {
  applications: readonly Application[]; picker: Picker; title: string;
  /** Keep this id listed even when the filter drops it (Apply: a first draft still running). */
  include?: string | null;
}) {
  const tx = useText(APPLY_TEXT);
  const { params, hrefWith } = useFlowParams();
  const rows = pickRows(applications, picker, include);
  const selected = rows.find((a) => a.id === params.get("id"))?.id ?? rows[0]?.id;
  return (
    <section className="card p-2" aria-label={title}>
      <p className="fl-eyebrow mb-2 px-2 pt-2">{title} · {rows.length}</p>
      {rows.length === 0 ? <p className="p-2 text-xs text-jh-mute">{tx("apply.kit.nothing-at-this-stage-yet")}</p> : (
        <ul>
          {rows.map((a) => {
            const on = a.id === selected;
            return (
              <li key={a.id}>
                <Link href={hrefWith({ id: a.id })} aria-current={on ? "true" : undefined}
                  className={`flex items-center gap-3 rounded-sm p-2 transition-colors duration-200 ease-out ${on ? "bg-jh-red-tint" : "hover:bg-jh-mist"}`}>
                  <CompanyLogo name={a.company} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-sm font-medium text-jh-ink">{a.company}</span>
                    <span className="block truncate text-xs text-jh-mute">{a.role}</span>
                  </span>
                  <StatePill state={a.state} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

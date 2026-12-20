"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { EmptyState, StatePill } from "@/components/pipeline/shared";
import { pickRows, type Picker } from "@/lib/flow/steps";
import type { Application } from "@/lib/pipeline/types";
import { useFlowParams } from "./useFlowParams";

// The left list on a flow page: the pipeline's applications filtered by status (and kit drafts), the selection in ?id=
// (else the first). No new data — a filter over usePipeline().applications.
export default function AppPicker({ applications, picker, title, include, empty }: {
  applications: readonly Application[]; picker: Picker; title: string;
  /** Keep this id listed even when the filter drops it (Apply: a first draft still running). */
  include?: string | null;
  empty: { title: string; body: string; action?: ReactNode };
}) {
  const { params, hrefWith } = useFlowParams();
  const rows = pickRows(applications, picker, include);
  const selected = rows.find((a) => a.id === params.get("id"))?.id ?? rows[0]?.id;
  return (
    <section className="card p-2" aria-label={title}>
      <p className="section-label px-2 pb-2 pt-1">{title} <span className="font-mono text-xs font-normal normal-case tracking-normal text-jh-mute">{rows.length}</span></p>
      {rows.length === 0 ? <EmptyState {...empty} /> : (
        <ul className="space-y-0.5">
          {rows.map((a) => {
            const on = a.id === selected;
            return (
              <li key={a.id}>
                <Link href={hrefWith({ id: a.id })} aria-current={on ? "true" : undefined}
                  className={`flex items-center gap-3 rounded-sm px-2 py-2 transition-colors duration-200 ease-out ${on ? "bg-jh-mist" : "hover:bg-jh-mist/60"}`}>
                  <CompanyLogo name={a.company} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-sm font-semibold text-jh-ink">{a.company}</span>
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

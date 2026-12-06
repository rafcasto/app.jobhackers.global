"use client";

import type { ReactNode } from "react";
import { bandForScore, isBestFit, STATE_LABEL, TRIAGE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";

/** The score, mono, one decimal; ink at or above the apply line, mute below. Never red — a low score is information. */
export function ScoreMark({ score }: { score: number | null | undefined }) {
  if (typeof score !== "number") return <span className="font-mono text-xs text-jh-mute-2 tabular-nums" aria-label="Not scored">—</span>;
  const band = bandForScore(score);
  return (
    <span className={`font-mono text-sm tabular-nums ${isBestFit(score) ? "text-jh-ink font-semibold" : "text-jh-mute"}`} title={band ?? undefined}>
      {score.toFixed(1)}
    </span>
  );
}

/** The first pass on an inbox row, where the score will sit once it is evaluated: the triage score in mono, the verdict as its title. Never red — a FAIL is information. */
export function TriageMark({ app }: { app: Pick<Application, "triage" | "triageStatus"> }) {
  if (app.triage) {
    const t = app.triage;
    const strong = t.verdict === "PASS";
    return <span className={`font-mono text-sm tabular-nums ${strong ? "text-jh-ink font-semibold" : "text-jh-mute"}`} title={`First pass: ${TRIAGE_LABEL[t.verdict]}${t.override === "priority" ? " (priority company)" : ""}`} aria-label={`First pass ${TRIAGE_LABEL[t.verdict]}, ${t.score ?? "no score"} of 5`}>{t.verdict === "SKIP" ? "skip" : (t.score ?? 0).toFixed(1)}<span className="text-[10px] text-jh-mute-2">t</span></span>;
  }
  if (app.triageStatus === "pending") return <span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-label="First pass running" />;
  return <span className="font-mono text-xs text-jh-mute-2 tabular-nums" aria-label="Not scored">—</span>;
}

export function StatePill({ state }: { state: ApplicationState }) {
  // The pill is a qualifier, not a verdict: neutral for every state, red for none.
  return <span className="pill-neutral whitespace-nowrap">{STATE_LABEL[state]}</span>;
}

export function Mono({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-xs tabular-nums text-jh-mute ${className}`}>{children}</span>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-6 text-center">
      <p className="font-display font-semibold text-jh-ink">{title}</p>
      <p className="mt-1 text-sm text-jh-mute">{body}</p>
      {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

export const fmtDays = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n} d`);
export const fmtPct = (p: number | null) => (p === null ? "—" : `${p % 1 === 0 ? p.toFixed(0) : p.toFixed(1)} %`);
export const fmtDate = (iso: string) => { const d = new Date(`${iso}T00:00:00`); return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };

export function SectionHeading({ children, count, right }: { children: ReactNode; count?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="section-label flex items-baseline gap-2">{children}{count !== undefined && <span className="font-mono text-xs font-normal normal-case tracking-normal text-jh-mute">{count}</span>}</h3>
      {right}
    </div>
  );
}

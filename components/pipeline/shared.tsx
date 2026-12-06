"use client";

import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { bandForScore, isBestFit, STATE_LABEL, TRIAGE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { tidyReport } from "@/lib/pipeline/reportMarkdown";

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

// Report tables never scroll sideways: on a sheet they fit the width and wrap inside their cells; on a phone each row
// stacks into a small card, every cell under its column's name (copied onto the cell as data-label by `labelCells`).
const REPORT_COMPONENTS: Components = {
  table: ({ node: _node, className, ...props }) => <table {...props} className={`not-prose my-5 block w-full border-collapse text-left text-sm sm:table ${className ?? ""}`} />,
  thead: ({ node: _node, ...props }) => <thead {...props} className="hidden sm:table-header-group" />,
  tbody: ({ node: _node, ...props }) => <tbody {...props} className="block space-y-3 sm:table-row-group sm:space-y-0" />,
  tr: ({ node: _node, ...props }) => <tr {...props} className="block rounded-sm border border-jh-line p-3 sm:table-row sm:rounded-none sm:border-0 sm:border-b sm:p-0" />,
  th: ({ node: _node, className, ...props }) => <th {...props} className={`border-b border-jh-line px-3 py-2 align-bottom text-xs font-semibold uppercase tracking-[0.08em] text-jh-mute first:pl-0 ${className ?? "[overflow-wrap:anywhere]"}`} />,
  td: ({ node: _node, ...props }) => <td {...props} className="block py-1 leading-relaxed text-jh-body [overflow-wrap:anywhere] before:block before:text-xs before:font-semibold before:uppercase before:tracking-[0.08em] before:text-jh-mute before:content-[attr(data-label)] first:font-semibold first:text-jh-ink first:before:hidden sm:table-cell sm:px-3 sm:py-2.5 sm:align-top sm:before:hidden sm:first:pl-0" />,
};

// Block B's "Match with CV" table: Importance and Match hold one or two short words that must sit on one line, so they
// get fixed room; JD signal and Evidence / gap are long prose and give up the width. Keyed by header name, so column
// order doesn't matter. Only applies from sm up (the phone layout stacks rows into cards).
const CV_MATCH_WIDTHS: Record<string, string> = { requirement: "21%", importance: "16%", match: "14%", "jd signal": "19%", "evidence / gap": "30%", "evidence/gap": "30%" };
function sizeColumns(table: HastNode, head: string[]) {
  const keys = head.map((h) => h.replace(/[*_`]/g, "").trim().toLowerCase());
  if (!keys.includes("importance") || !keys.includes("match")) return;
  table.properties = { ...table.properties, className: [...((table.properties?.className as string[] | undefined) ?? []), "sm:table-fixed"] };
  const ths: HastNode[] = [];
  const collect = (m: HastNode) => { if (m.type === "element" && m.tagName === "th") ths.push(m); else (m.children ?? []).forEach(collect); };
  collect(table);
  ths.forEach((th, i) => {
    const w = CV_MATCH_WIDTHS[keys[i]];
    if (!w) return;
    th.properties = { ...th.properties, style: `width:${w}` };
    if (keys[i] === "importance" || keys[i] === "match") th.properties.className = ["[overflow-wrap:normal]"];
  });
}

/** A rehype step: each body cell carries its column's header text, so the stacked phone layout can name it. */
function labelCells() {
  const text = (n: HastNode): string => (n.type === "text" ? n.value ?? "" : (n.children ?? []).map(text).join(""));
  const walk = (n: HastNode, headers: string[] | null) => {
    if (n.type === "element" && n.tagName === "table") {
      const head: string[] = [];
      const collect = (m: HastNode) => { if (m.type === "element" && m.tagName === "th") head.push(text(m).trim()); else (m.children ?? []).forEach(collect); };
      collect(n);
      headers = head;
      sizeColumns(n, head);
    }
    if (n.type === "element" && n.tagName === "tr" && headers) {
      (n.children ?? []).filter((c) => c.type === "element" && c.tagName === "td").forEach((c, i) => { c.properties = { ...c.properties, dataLabel: headers![i] ?? "" }; });
    }
    (n.children ?? []).forEach((c) => walk(c, headers));
  };
  return (tree: HastNode) => walk(tree, null);
}
interface HastNode { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] }

/** An evaluation report (or any long mode answer with tables), rendered as prose. */
export function Report({ markdown }: { markdown: string }) {
  return (
    <div className="prose prose-sm max-w-none text-jh-body prose-headings:font-display prose-headings:text-jh-ink prose-strong:text-jh-ink prose-code:text-xs">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[labelCells]} components={REPORT_COMPONENTS}>{tidyReport(markdown)}</ReactMarkdown>
    </div>
  );
}

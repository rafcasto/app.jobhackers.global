"use client";

import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { bandForScore, isBestFit, STATE_LABEL, TRIAGE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { tidyReport } from "@/lib/pipeline/reportMarkdown";

/** The score, mono, one decimal; ink at or above the apply line, mute below. Never red — a low score is information. */
export function ScoreMark({ score }: { score: number | null | undefined }) {
  if (typeof score !== "number") return <span className="font-mono text-xs text-jh-mute tabular-nums" aria-label="Not scored">—</span>;
  const band = bandForScore(score);
  return (
    <span className={`font-mono text-sm tabular-nums ${isBestFit(score) ? "text-jh-ink font-semibold" : "text-jh-mute"}`} title={band ?? undefined}>
      {score.toFixed(1)}
    </span>
  );
}

/** Triage on an inbox row, where the score will sit once it is evaluated: the triage score in mono with the word "quick"
 * under it, so it never reads as a full evaluation score; the verdict as its title. Never red — a FAIL is information. */
export function TriageMark({ app }: { app: Pick<Application, "triage" | "triageStatus"> }) {
  if (app.triage) {
    const t = app.triage;
    const strong = t.verdict === "PASS";
    return (
      <span role="img" className="inline-flex flex-col items-start leading-tight" title={`Quick score: ${TRIAGE_LABEL[t.verdict]}${t.override === "priority" ? " (priority company)" : ""}`} aria-label={`Quick score ${TRIAGE_LABEL[t.verdict]}, ${t.score ?? "no score"} of 5`}>
        <span className={`font-mono text-sm tabular-nums ${strong ? "text-jh-ink font-semibold" : "text-jh-mute"}`} aria-hidden>{t.verdict === "SKIP" ? "skip" : (t.score ?? 0).toFixed(1)}</span>
        <span className="text-[10px] text-jh-mute" aria-hidden>quick</span>
      </span>
    );
  }
  if (app.triageStatus === "pending") return <span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-label="Quick score running" />;
  return <span className="font-mono text-xs text-jh-mute tabular-nums" aria-label="Not scored">—</span>;
}

/** A status's tint (ux-mockup/flow.html): always with its dot and its word, never colour alone. Inbox stays neutral. */
const STATE_TONE: Record<ApplicationState, string> = {
  discovered: "", evaluated: "fl-tone-vis", speculative: "fl-tone-vis", applied: "fl-tone-cyan", responded: "fl-tone-violet",
  assessment: "fl-tone-amber", interview: "fl-tone-gold", offer: "fl-tone-green", hired: "fl-tone-green",
  rejected: "fl-tone-red", discarded: "fl-tone-red", skip: "fl-tone-red",
};
export function StatePill({ state }: { state: ApplicationState }) {
  return <span className={`fl-chip ${STATE_TONE[state]}`}>{STATE_LABEL[state]}</span>;
}

export function Mono({ children, className = "", title }: { children: ReactNode; className?: string; title?: string }) {
  return <span title={title} className={`font-mono text-xs tabular-nums text-jh-mute ${className}`}>{children}</span>;
}

export function EmptyState({ title, body, action }: { title: ReactNode; body: ReactNode; action?: ReactNode }) {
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
  td: ({ node: _node, className, ...props }) => <td {...props} className={`block py-1 leading-relaxed text-jh-body ${className ?? "[overflow-wrap:anywhere]"} before:block before:text-xs before:font-semibold before:uppercase before:tracking-[0.08em] before:text-jh-mute before:content-[attr(data-label)] first:font-semibold first:text-jh-ink first:before:hidden sm:table-cell sm:px-3 sm:py-2.5 sm:align-top sm:before:hidden sm:first:pl-0`} />,
};

// Every evaluation-report table gets fixed column widths, so short columns (Importance, Match, Status, Weight) keep
// room for their words and the long prose columns give up the width. A profile matches a table by its exact set of
// header names (order doesn't matter); a table with no profile keeps the browser's automatic layout. In a sized table
// words break only when a single word can't fit its column. All of this applies from sm up — on a phone rows stack.
const COLUMN_PROFILES: Record<string, string>[] = [
  // B) Match with CV
  { requirement: "21%", importance: "16%", match: "14%", "jd signal": "19%", "evidence / gap": "30%" },
  // E) Customization Plan and the LinkedIn changes table
  { "#": "5%", section: "18%", "current status": "25%", "proposed change": "29%", why: "23%" },
  // G) Posting Legitimacy
  { signal: "26%", finding: "56%", weight: "18%" },
  // Role clarity
  { point: "28%", status: "16%", evidence: "56%" },
  // A) Role Summary
  { field: "22%", value: "78%" },
  // D) Comp and Demand
  { "data point": "26%", value: "40%", source: "34%" },
  // F) Interview Plan
  { "#": "4%", "jd requirement": "13%", "star+r story": "13%", s: "12%", t: "12%", a: "14%", r: "13%", reflection: "19%" },
  // Lead checks summary
  { signal: "45%", status: "55%" },
  // Score evidence
  { dimension: "18%", status: "14%", "source or observation": "36%", "unresolved question": "32%" },
];
const headerKey = (h: string) => h.replace(/[*_`]/g, "").replace(/\s*\/\s*/g, " / ").replace(/\s+/g, " ").trim().toLowerCase();
const WHOLE_WORDS = "[overflow-wrap:break-word]";
function sizeColumns(table: HastNode, head: string[]) {
  const keys = head.map(headerKey);
  const profile = COLUMN_PROFILES.find((p) => Object.keys(p).length === keys.length && keys.every((k) => k in p));
  if (!profile) return;
  table.properties = { ...table.properties, className: ["sm:table-fixed"] };
  const cells: HastNode[] = [];
  const collect = (m: HastNode) => { if (m.type === "element" && (m.tagName === "th" || m.tagName === "td")) cells.push(m); else (m.children ?? []).forEach(collect); };
  collect(table);
  for (const c of cells) c.properties = { ...c.properties, className: [WHOLE_WORDS] };
  cells.filter((c) => c.tagName === "th").forEach((th, i) => { th.properties = { ...th.properties, style: `width:${profile[keys[i]]}` }; });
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

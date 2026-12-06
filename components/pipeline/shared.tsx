"use client";

import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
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

// Report tables never scroll sideways: on a sheet they fit the width; on a phone each row stacks into a small card,
// every cell under its column's name (copied onto the cell as data-label by `reportCells`).
// Words never break mid-word: a short column (importance, match) keeps its words whole, and the long ones (the JD
// signal, the evidence) take the width. A match cell (✅ / ⚠️ / ❌) becomes an icon and a word, in one colour each.
const TONE = {
  strong: { Icon: CircleCheck, className: "text-rb-green-dark" },
  partial: { Icon: CircleDashed, className: "text-jh-ink" },
  missing: { Icon: CircleX, className: "text-jh-red" },
} as const;
type Tone = keyof typeof TONE;

/** "critical (structural)" → the word, with its qualifier small and grey under it. Anything else as written. */
function cellBody(children: ReactNode): ReactNode {
  const text = typeof children === "string" ? children : Array.isArray(children) && children.every((c) => typeof c === "string") ? children.join("") : null;
  const m = text && text.length <= 40 ? text.match(/^([^()]+?)\s*\(([^()]+)\)$/) : null;
  return m ? <><span className="block">{m[1]}</span><span className="block text-xs text-jh-mute">{m[2]}</span></> : children;
}

const REPORT_COMPONENTS: Components = {
  table: ({ node: _node, ...props }) => <table {...props} className="not-prose my-6 block w-full border-collapse text-left text-sm sm:table" />,
  thead: ({ node: _node, ...props }) => <thead {...props} className="hidden sm:table-header-group" />,
  tbody: ({ node: _node, ...props }) => <tbody {...props} className="block space-y-3 sm:table-row-group sm:space-y-0" />,
  tr: ({ node: _node, ...props }) => <tr {...props} className="block rounded-sm border border-jh-line p-4 sm:table-row sm:rounded-none sm:border-0 sm:border-b sm:p-0" />,
  th: ({ node: _node, ...props }) => <th {...props} className="whitespace-nowrap border-b border-jh-line-2 py-2 pr-4 align-bottom text-xs font-semibold uppercase tracking-[0.08em] text-jh-mute last:pr-0" />,
  td: ({ node: _node, children, ...props }) => {
    const tone = (props as { "data-tone"?: Tone })["data-tone"];
    const T = tone ? TONE[tone] : null;
    return (
      <td {...props} className="block py-1.5 leading-relaxed text-jh-body break-words before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:tracking-[0.08em] before:text-jh-mute before:content-[attr(data-label)] first:pb-2 first:font-medium first:text-jh-ink first:before:hidden sm:table-cell sm:py-3 sm:pr-4 sm:align-top sm:before:hidden sm:first:pb-3 sm:last:pr-0">
        {T ? <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${T.className}`}><T.Icon className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />{children}</span> : cellBody(children)}
      </td>
    );
  },
};

const el = (tagName: string, className: string[], children: HastNode[]): HastNode => ({ type: "element", tagName, properties: { className }, children });
const txt = (value: string): HastNode => ({ type: "text", value });
const isEl = (n: HastNode, tag: string) => n.type === "element" && n.tagName === tag;
const rowsOf = (n: HastNode, tag: "thead" | "tbody") => (n.children ?? []).filter((c) => isEl(c, tag)).flatMap((g) => (g.children ?? []).filter((r) => isEl(r, "tr")));
const cellsOf = (tr: HastNode) => (tr.children ?? []).filter((c) => isEl(c, "td") || isEl(c, "th"));

/**
 * The requirements table (Block B: Requirement · Importance · Match · JD signal · Evidence) as three columns, so
 * nothing is squeezed at any width: the requirement with its importance in small grey under it, the match, and the
 * evidence with the JD signal under it. Any other table is left as written.
 */
function reshapeMatchTable(table: HastNode, text: (n: HastNode) => string): void {
  const head = rowsOf(table, "thead")[0];
  if (!head) return;
  const names = cellsOf(head).map((c) => text(c).trim());
  const find = (re: RegExp) => names.findIndex((n) => re.test(n));
  const req = find(/requirement|skill|criteri/i), match = find(/^match|^fit|^status/i), ev = find(/evidence|gap|proof/i);
  if (req < 0 || match < 0 || ev < 0) return;
  const imp = find(/importance|weight|priority|level/i), jd = find(/jd|signal|posting|where/i);
  const th = (label: string) => ({ ...el("th", [], [txt(label)]) });
  head.children = [th(names[req]), th(names[match]), th(names[ev])];
  for (const tr of rowsOf(table, "tbody")) {
    const cells = cellsOf(tr);
    const at = (i: number) => (i >= 0 ? cells[i] : undefined);
    const importance = at(imp) ? text(at(imp)!).trim().replace(/\s*\(([^()]+)\)\s*$/, " · $1") : "";
    const signal = at(jd) ? text(at(jd)!).trim() : "";
    const first = at(req)!, evidence = at(ev)!;
    first.children = [...(first.children ?? []), ...(importance ? [el("span", ["mt-0.5", "block", "text-xs", "font-normal", "text-jh-mute"], [txt(importance)])] : [])];
    evidence.children = [...(evidence.children ?? []), ...(signal ? [el("span", ["mt-1", "block", "text-xs", "text-jh-mute"], [txt(`In the posting: ${signal}`)])] : [])];
    tr.children = [first, at(match)!, evidence];
  }
}

/** Gaps first: rows whose match is Missing, then Partial, then Strong; rows without a mark keep their place after them. */
function sortByTone(table: HastNode): void {
  const rank: Record<string, number> = { missing: 0, partial: 1, strong: 2 };
  for (const body of (table.children ?? []).filter((c) => isEl(c, "tbody"))) {
    const trs = (body.children ?? []).filter((r) => isEl(r, "tr"));
    const toneOf = (tr: HastNode) => cellsOf(tr).map((c) => c.properties?.dataTone as string | undefined).find(Boolean);
    if (!trs.some(toneOf)) continue;
    body.children = trs.map((tr, i) => ({ tr, i, r: rank[toneOf(tr) ?? ""] ?? 3 })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.tr);
  }
}

/** A rehype step over every table: the requirements table reshaped, each body cell carrying its column's header (for the phone layout), a cell that opens with a match mark carrying its tone instead of the emoji, gaps sorted first. */
function reportCells() {
  const MARKS: [RegExp, Tone][] = [[/^\s*(?:✅|✔️?|☑️?|🟢)\s*/u, "strong"], [/^\s*(?:⚠️?|🟡|🟠|◐)\s*/u, "partial"], [/^\s*(?:❌|✖️?|⛔|🔴)\s*/u, "missing"]];
  const text = (n: HastNode): string => (n.type === "text" ? n.value ?? "" : (n.children ?? []).map(text).join(""));
  const firstText = (n: HastNode): HastNode | null => (n.type === "text" ? n : (n.children ?? []).reduce<HastNode | null>((f, c) => f ?? firstText(c), null));
  const walk = (n: HastNode, headers: string[] | null) => {
    if (n.type === "element" && n.tagName === "table") {
      reshapeMatchTable(n, text);
      const head: string[] = [];
      const collect = (m: HastNode) => { if (m.type === "element" && m.tagName === "th") head.push(text(m).trim()); else (m.children ?? []).forEach(collect); };
      collect(n);
      headers = head;
    }
    if (n.type === "element" && n.tagName === "tr" && headers) {
      (n.children ?? []).filter((c) => c.type === "element" && c.tagName === "td").forEach((c, i) => {
        const props: Record<string, unknown> = { ...c.properties, dataLabel: headers![i] ?? "" };
        const t = firstText(c);
        const hit = t?.value ? MARKS.find(([re]) => re.test(t.value!)) : undefined;
        if (t && hit) { t.value = t.value!.replace(hit[0], ""); props.dataTone = hit[1]; }
        c.properties = props;
      });
    }
    (n.children ?? []).forEach((c) => walk(c, headers));
    if (n.type === "element" && n.tagName === "table") sortByTone(n);
  };
  return (tree: HastNode) => walk(tree, null);
}
interface HastNode { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] }

/** An evaluation report (or any long mode answer with tables), rendered as prose. */
export function Report({ markdown }: { markdown: string }) {
  return (
    <div className="prose prose-sm max-w-none text-jh-body prose-headings:font-display prose-headings:text-jh-ink prose-strong:text-jh-ink prose-code:text-xs">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[reportCells]} components={REPORT_COMPONENTS}>{markdown}</ReactMarkdown>
    </div>
  );
}

"use client";

import { Building2, ChevronDown, CircleCheck, CircleHelp, CircleSlash } from "lucide-react";
import { prepQuestions, readMachineSummary, scoreLevers } from "@/lib/pipeline/careerops/web/machine-summary.mjs";
import { ignoredByScore, leverCopy, scoreBandSummary, scoringDimensions } from "@/lib/pipeline/careerops/web/score-claims.mjs";
import { companyCardModel, factLine, isConclusion } from "@/lib/pipeline/careerops/web/company-history.mjs";
import { companyCardPayload } from "@/lib/pipeline/companyHistory";
import type { Application, Touch } from "@/lib/pipeline/types";
import { paths, useLiveCollection } from "@/lib/firestore/db";
import type { DiscoverCandidate } from "@/lib/discover/candidates";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

// career-ops' web report view, around the report (components/report-view.tsx): score levers above it, then the prep
// pack, the company evidence card and the score methodology — upstream's pure modules (lib/pipeline/careerops/web,
// vendored verbatim) do the reading; these are their components in the portal's look.

type Lever = { text: string };

function ItemList({ title, hint, items, dot, tag }: { title: string; hint: string; items: string[]; dot: string; tag?: string }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-xs font-semibold text-jh-ink">{title}</p>
      <p className="text-xs text-jh-mute">{hint}</p>
      <ul className="mt-2 space-y-1.5">
        {items.map((t) => (
          <li key={t} className="flex items-start gap-2 text-sm text-jh-body">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden />
            <span className="min-w-0 flex-1">{t}</span>
            {tag && <span className="shrink-0 text-xs uppercase tracking-wide text-jh-mute">{tag}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** web score-levers.tsx: what holds the score down, the CV gaps, what works for you, what to verify. */
export function ScoreLevers({ report }: { report: string }) {
  const s = readMachineSummary(report);
  if (!s) return null;
  const { holding, close, verify, strengths } = scoreLevers(s) as { holding: Lever[]; close: Lever[]; verify: string[]; strengths: string[] };
  if (holding.length + close.length + verify.length + strengths.length === 0) return null;
  const copy = leverCopy();
  return (
    <section aria-label={copy.sectionTitle} className="card p-4">
      <p className="section-label">{copy.sectionTitle}</p>
      <div className="mt-3 grid gap-5 sm:grid-cols-2">
        <ItemList title={copy.holdingTitle} hint={copy.holdingHint} items={holding.map((l) => l.text)} dot="bg-jh-red" tag="blocker" />
        <ItemList title={copy.closeTitle} hint={copy.closeHint} items={close.map((l) => l.text)} dot="bg-jh-warn-dot" />
        <ItemList title={copy.strengthsTitle} hint={copy.strengthsHint} items={strengths} dot="bg-rb-green-dark" />
        <ItemList title={copy.verifyTitle} hint={copy.verifyHint} items={verify} dot="bg-sky-500" />
      </div>
    </section>
  );
}

const MATCH_LABEL: Record<string, { text: string; className: string }> = {
  strong: { text: "prove it", className: "text-rb-green-dark" },
  partial: { text: "show depth", className: "text-jh-warn" },
  missing: { text: "gap plan", className: "text-jh-red" },
};

/** web prep-pack.tsx: one likely screening question per important requirement, from Block B's mirrored table. */
export function PrepPack({ report, company }: { report: string; company: string }) {
  const tx = useText(BOARD_TEXT);
  const s = readMachineSummary(report);
  const questions = (s ? prepQuestions(s) : []) as { requirement: string; importance: string; match: string; question: string }[];
  if (!questions.length) return null;
  return (
    <details className="card group overflow-hidden">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3">
        <span className="text-sm font-semibold text-jh-ink">{tx("board.report.interview-prep")}</span>
        <span className="hidden truncate text-xs text-jh-mute sm:inline">{questions.length} likely question{questions.length === 1 ? "" : "s"}{" "}{tx("board.report.from-the-requirements-this-role-weighs")}</span>
        <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-jh-mute transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-jh-line px-4 py-3">
        <ol className="space-y-3">
          {questions.map((q) => (
            <li key={q.requirement} className="text-sm">
              <p className="text-jh-ink">{q.question}</p>
              <p className="mt-0.5 text-xs text-jh-mute">{q.requirement} · {q.importance} · <span className={MATCH_LABEL[q.match]?.className}>{MATCH_LABEL[q.match]?.text}</span></p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-jh-mute">{tx("board.report.pair-each-question-with-a-star")}{" "}{company || tx("board.report.this-role")}{" "}{tx("board.report.under-interview-and-offer")}</p>
      </div>
    </details>
  );
}

type Verdict = { kind: "finding" | "absence" | "not-checked"; headline: string; detail: string | null };
const ICON = { finding: CircleCheck, absence: CircleSlash, "not-checked": CircleHelp } as const;

/** web company-evidence.tsx: what you already know about this company, from your own tracker. */
export function CompanyEvidence({ uid, company, applications, touches, today }: { uid?: string; company: string; applications: Application[]; touches: Touch[]; today: string }) {
  const tx = useText(BOARD_TEXT);
  // Upstream's scan history: every posting your scans found, and every row's posting URL.
  const { data: candidates, loading } = useLiveCollection<DiscoverCandidate>(uid, paths.discoverCandidates, "foundAt");
  const sightings = loading ? [] : [
    ...candidates.map((c) => ({ url: c.url, company: c.company, title: c.role, date: new Date(c.foundAt).toISOString(), closed: c.status === "closed" })),
    ...applications.filter((a) => a.url).map((a) => ({ url: a.url!, company: a.company, title: a.role, date: a.discoveredAt, closed: a.discardReason === "posting_closed" })),
  ];
  const model = companyCardModel(companyCardPayload(applications, touches, company, today, sightings)) as { available: boolean; company: string | null; responsiveness: Verdict | null; churn: Verdict | null; facts: Record<string, unknown>[]; explanations: string[] };
  if (!model.available) return null;
  const lines = model.facts.slice(0, 5).map((f) => factLine(f) as string | null).filter((l): l is string => typeof l === "string");
  return (
    <section className="card p-4" aria-label="Company evidence">
      <div className="flex items-center gap-2"><Building2 className="h-4 w-4 text-jh-ink" strokeWidth={1.5} aria-hidden /><h2 className="font-display text-ui font-semibold text-jh-ink">{tx("board.report.what-you-already-know-about")}{" "}{model.company ?? company}</h2></div>
      <div className="mt-3 grid gap-2.5">
        {[model.responsiveness, model.churn].filter((v): v is Verdict => !!v).map((v) => {
          const Icon = ICON[v.kind] ?? CircleHelp;
          return (
            <div key={v.headline} className="flex items-start gap-2.5">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${isConclusion(v) ? "text-jh-ink" : "text-jh-mute-2"}`} strokeWidth={1.5} aria-hidden />
              <div className="min-w-0"><p className={`text-sm ${isConclusion(v) ? "text-jh-ink" : "text-jh-mute"}`}>{v.headline}</p>{v.detail && <p className="text-xs text-jh-mute">{v.detail}</p>}</div>
            </div>
          );
        })}
      </div>
      {lines.length > 0 && <ul className="mt-3 grid gap-1">{lines.map((l, i) => <li key={i} className="text-xs text-jh-mute">{l}</li>)}</ul>}
    </section>
  );
}

const BLOCKS: [string, string][] = [
  ["A", "Plain-English summary of the role"],
  ["B", "A table of how your CV matches each requirement, how much each requirement matters for this posting, and the gaps. Importance does not change the 1 to 5 score."],
  ["C", "Strategy. How to position yourself for this role."],
  ["D", "Compensation. Unknown when the posting states no pay."],
  ["E", "Personalization notes for your application"],
  ["F", "Interview prep. STAR stories tailored to this job."],
  ["G", "Posting legitimacy. A check that the listing is real. It does not change the 1 to 5 score."],
];

/** web score-methodology.tsx: the five dimensions, the bands, what does not move the score, what each block means. */
export function ScoreMethodology() {
  const tx = useText(BOARD_TEXT);
  return (
    <details className="card group overflow-hidden">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-jh-ink">
        {tx("board.report.how-jobhackers-scored-this-and-why")}
        <ChevronDown className="ml-auto h-4 w-4 text-jh-mute transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-5 border-t border-jh-line px-4 py-4 text-sm">
        <p className="text-jh-mute">{tx("board.report.every-role-is-scored")}{" "}<strong className="text-jh-ink">{tx("board.report.1-0-to-5-0")}</strong>{" "}{tx("board.report.from-five-dimensions-the-global-score")}</p>
        <ul className="space-y-1 text-jh-mute">{(scoreBandSummary() as string[]).map((l) => <li key={l}>{l}</li>)}</ul>
        <div>
          <p className="section-label mb-2">{tx("board.report.the-five-dimensions")}</p>
          <ul className="space-y-1.5">{(scoringDimensions() as { name: string; detail: string }[]).map((r) => <li key={r.name}><span className="font-semibold text-jh-ink">{r.name}.</span> <span className="text-jh-mute">{r.detail}</span></li>)}</ul>
        </div>
        <p className="text-jh-mute">{tx("board.report.these-do-not-move-the-score", { list: (ignoredByScore() as string[]).join(", ") })}</p>
        <div>
          <p className="section-label mb-2">{tx("board.report.what-each-report-block-means")}</p>
          <ul className="space-y-2">{BLOCKS.map(([k, v]) => <li key={k} className="flex items-start gap-2.5"><span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-jh-mist text-xs font-semibold text-jh-ink">{k}</span><span className="text-jh-mute">{v}</span></li>)}</ul>
        </div>
      </div>
    </details>
  );
}

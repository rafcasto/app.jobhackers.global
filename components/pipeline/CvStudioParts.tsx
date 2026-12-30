"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { runMode } from "@/lib/modes/client";
import { buildRewritePrompt, MAX_INSTRUCTION, parseRewrite } from "@/lib/pipeline/careerops/cv-rewrite.mjs";
import { coverageBand } from "@/lib/pipeline/careerops/keyword-coverage.mjs";
import { keywordsIn, type StudioBullet, type StudioCoverage } from "@/lib/pipeline/cvStudio";
import { rewriteClaims } from "@/lib/pdf/factGate";
import type { Workbook } from "@/lib/pipeline/types";
import { ToolsWord as Word } from "@/components/pipeline/Words";

// career-ops' CV Studio coverage meter (web components/cv-studio/coverage-meter.tsx): the report's keywords the CV as it
// will print carries, upstream's bands (75 / 50), what your edits removed and what is missing.
export function CoverageMeter({ coverage }: { coverage: StudioCoverage }) {
  const total = coverage.present.length + coverage.missing.length;
  if (!total) return <p className="fact"><Word k="tools.studio.this-report-has-no-extracted-keywords" /></p>;
  const band = coverageBand(coverage.pct) as "high" | "mid" | "low" | "unknown";
  const bar = { high: "bg-rb-green-dark", mid: "bg-jh-warn-dot", low: "bg-jh-red", unknown: "bg-jh-mute-2" }[band];
  return (
    <section aria-label="Keyword coverage" className="card space-y-2 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-ui font-semibold text-jh-ink"><Word k="tools.studio.job-keyword-coverage" /></h2>
        <p className="font-mono text-sm text-jh-ink">{coverage.present.length}/{total} · {coverage.pct}%</p>
      </div>
      <div className="h-2 overflow-hidden rounded-pill bg-jh-mist" role="meter" aria-label="Job keyword coverage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverage.pct ?? 0}>
        <div className={`h-full rounded-pill transition-[width] duration-300 ${bar}`} style={{ width: `${coverage.pct ?? 0}%` }} />
      </div>
      {coverage.dropped.length > 0 && <p role="status" className="text-xs text-jh-warn"><Word k="tools.studio.your-edits-removed-which-the-tailored" v={{ list: coverage.dropped.join(", ") }} /></p>}
      {coverage.missing.length > 0 && <p className="text-xs text-jh-mute">Missing: {coverage.missing.join(", ")}. Add one only if it is true for you.</p>}
    </section>
  );
}

type Proposal = { kind: "idle" } | { kind: "running" } | { kind: "ready"; text: string; keywords: string[]; warning: string | null } | { kind: "failed"; error: string };
const QUICK = ["Shorter", "Lead with the result", "Plainer wording", "Use a job keyword only if it is true"];

// career-ops' CV Studio rewrite (section-card RewritePanel, rewrite.mjs): upstream's prompt and reply parser, verbatim;
// the model proposes, upstream's rewrite check (the CV fact gate on the bullet, auditClaims against it, cv-voice's stock
// phrases) discards anything your CV doesn't support, and you accept or reject.
export function RewritePanel({ bullet, current, keywords, user, workbook, onUse }: { bullet: StudioBullet; current: string; keywords: string[]; user: { getIdToken: () => Promise<string> } | null; workbook: Workbook | null | undefined; onUse: (text: string) => void }) {
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<Proposal>({ kind: "idle" });
  async function run(text: string) {
    if (!user || proposal.kind === "running") return;
    setProposal({ kind: "running" });
    try {
      const token = await user.getIdToken();
      const prompt = buildRewritePrompt({ instruction: text.slice(0, MAX_INSTRUCTION), base: bullet.base, tailored: current, keywords });
      const reply = await runMode({ token, mode: "tool", messages: [{ role: "user", content: prompt }], context: {}, options: { toolId: "cv-rewrite" } }, () => {});
      const out = parseRewrite(reply) as string | null;
      if (!out) return setProposal({ kind: "failed", error: "The AI replied without a usable bullet. Try a different instruction." });
      const check = rewriteClaims(out, [bullet.base, bullet.tailored].filter((t) => t !== null).join("\n"), workbook);
      if (check.error) return setProposal({ kind: "failed", error: check.error });
      if (check.claims.length) return setProposal({ kind: "failed", error: `The rewrite was discarded because it adds wording this bullet does not support: ${check.claims.join(", ")}.` });
      setProposal({ kind: "ready", text: out, keywords: keywordsIn(keywords, out).filter((k) => !keywordsIn(keywords, current).includes(k)), warning: check.warning });
    } catch (e) { setProposal({ kind: "failed", error: e instanceof Error ? e.message : "The rewrite failed." }); }
  }
  return (
    <div className="mt-2 space-y-2 rounded-sm border border-jh-line bg-jh-mist/40 p-2.5">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (instruction.trim()) void run(instruction.trim()); }}>
        <input value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={MAX_INSTRUCTION} placeholder="How should this bullet change?" aria-label="Rewrite instruction" className="field h-8 min-w-0 flex-1 py-0 text-sm" />
        <button type="submit" disabled={proposal.kind === "running" || !instruction.trim() || !user} className="btn-primary btn-sm"><Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.studio.rewrite" /></button>
      </form>
      <div className="flex flex-wrap gap-1">
        {QUICK.map((q) => <button key={q} type="button" disabled={proposal.kind === "running" || !user} onClick={() => { setInstruction(q); void run(q); }} className="rounded-pill border border-jh-line bg-white px-2 py-0.5 text-xs text-jh-mute hover:text-jh-ink disabled:opacity-50">{q}</button>)}
      </div>
      {proposal.kind === "running" && <p className="text-xs text-jh-mute animate-pulse">Drafting a rewrite — one small AI call.</p>}
      {proposal.kind === "failed" && <p role="alert" className="text-xs text-jh-red">{proposal.error}</p>}
      {proposal.kind === "ready" && (
        <div className="space-y-1.5 rounded-sm border border-jh-line bg-white p-2 text-sm">
          <p className="text-jh-body" aria-label="Suggested rewrite">{proposal.text}</p>
          {proposal.warning && <p className="text-xs text-jh-mute"><Word k="tools.studio.a-long-dash-in-new-wording" /></p>}
          {proposal.keywords.length > 0 && <p className="flex flex-wrap gap-1">{proposal.keywords.map((k) => <span key={k} className="rounded-pill bg-jh-mist px-2 py-0.5 text-xs text-jh-ink" title="Job keyword this rewrite added">{k}</span>)}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => onUse(proposal.text)} className="btn-primary btn-sm"><Word k="tools.studio.accept" /></button>
            <button type="button" onClick={() => setProposal({ kind: "idle" })} className="quiet text-sm"><Word k="tools.studio.reject" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

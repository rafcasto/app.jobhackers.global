"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ShieldAlert, X } from "lucide-react";
import { mergeDoc, patchDoc, paths } from "@/lib/firestore/db";
import { FACTS_SECTION, allowPatch, claimAdvice, exceptions, removePatch, type FactResult } from "@/lib/pdf/factGate";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { KitWord as Word } from "@/components/pipeline/Words";

const KIND: Record<string, string> = {
  tool: "tool", title: "title", employer: "employer", company: "employer", scope: "scope", drift: "wording", association: "pairing",
  hidden: "hidden entry", "ask-first": "ask-first entry", authorship: "authorship", adoption: "adoption",
};

// The CV fact gate's verdict (verify-cv-facts.mjs), as generate-pdf.mjs prints it: block stops the document, warn lets
// it through with the reasons, pass says so. A claim that is true but missing from the sources can be allowed here —
// upstream's config/cv-facts.json allow lists — or, better, added to Profile › CV.
export default function FactGate({ result, workbook, uid, app }: { result: FactResult; workbook: Workbook | null | undefined; uid?: string; app?: Pick<Application, "id" | "factAllowAsk"> }) {
  const [busy, setBusy] = useState(false);
  const allowed = exceptions(workbook);
  const voiceTells = (result.voice?.issues ?? []).filter((i) => i.kind === "banned-phrase").map((i) => i.value);
  const dashes = [...new Set((result.voice?.issues ?? []).filter((i) => i.kind === "em-dash").map((i) => i.value))];

  async function save(patch: Record<string, string>) {
    if (!uid) return;
    setBusy(true);
    try { await mergeDoc(paths.workbook(uid), { [FACTS_SECTION]: patch }); } finally { setBusy(false); }
  }
  const allow = (kind: "metric" | "fact", value: string) => void save(allowPatch(workbook, kind, value));
  // career-ops' --allow-ask=<id>: an ask-first cv.md entry, used for this application only after the member agrees.
  async function setAsk(next: string[]) {
    if (!uid || !app) return;
    setBusy(true);
    try { await patchDoc(paths.application(uid, app.id), { factAllowAsk: next }); } finally { setBusy(false); }
  }
  const asked = app?.factAllowAsk ?? [];
  const approve = (id: string) => void setAsk([...new Set([...asked, id])]);
  const revoke = (id: string) => void setAsk(asked.filter((x) => x !== id));
  const approved = result.withheld.filter((w) => w.approved);
  const AllowBtn = ({ kind, value }: { kind: "metric" | "fact"; value: string }) => uid ? <button type="button" disabled={busy} onClick={() => allow(kind, value)} className="quiet shrink-0 text-xs"><Word k="kit.facts.its-true-allow" /></button> : null;

  return (
    <section className="space-y-2 rounded-sm border border-jh-line p-3" aria-label="CV fact check">
      {result.verdict === "pass" && <p className="flex items-center gap-1.5 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Fact check passed — every number, employer, title and tool is in your CV or proof points.</p>}
      {result.configError && <p role="alert" className="text-sm text-jh-red"><span className="font-semibold"><Word k="kit.facts.fact-rules-cant-be-read" /></span>{" "}<Word k="kit.facts.fix-it-under" v={{ problem: result.configError }} />{" "}<Link href="/cv?section=cv-facts" className="link text-sm"><Word k="kit.facts.cv-fact-rules" /></Link>{" "}<Word k="kit.facts.nothing-was-checked" /></p>}
      {result.verdict === "block" && !result.configError && (
        <>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-jh-red"><ShieldAlert className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {result.invented.length || result.unsupportedFacts.length || result.forbidden.length ? "Fact check failed — this CV says things your CV and proof points don’t back, so it can’t be downloaded." : "Voice check failed — this CV uses stock wording that isn’t yours, so it can’t be downloaded."}</p>
          <ul className="space-y-1.5 text-sm">
            {voiceTells.map((v) => <li key={`v:${v}`} className="flex items-start justify-between gap-3"><span><span className="font-mono text-xs text-jh-mute">stock phrase</span> <span className="text-jh-ink">&ldquo;{v}&rdquo;</span> <span className="block text-xs text-jh-mute"><Word k="kit.facts.not-in-your-cv-keep-your" /></span></span><AllowBtn kind="fact" value={v} /></li>)}
            {result.invented.map((m) => (
              <li key={`m:${m}`} className="flex items-start justify-between gap-3"><span><span className="font-mono text-xs text-jh-mute">number</span> <span className="text-jh-ink">{m}</span></span><AllowBtn kind="metric" value={m} /></li>
            ))}
            {result.unsupportedFacts.map((c) => {
              const advice = c.kind === "ask-first" ? "Your CV marks this entry ask-first: use it only if you want it for this application." : claimAdvice(c);
              const withheld = c.kind === "hidden" || c.kind === "ask-first";
              return (
                <li key={`f:${c.kind}:${c.value}`} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="font-mono text-xs text-jh-mute">{KIND[c.kind] ?? c.kind}</span> <span className="text-jh-ink">{c.value}</span>
                    {c.sourceLine && <span className="block text-xs text-jh-mute"><Word k="kit.facts.your-cv-says" v={{ line: c.sourceLine }} /></span>}
                    {advice && <span className="block text-xs text-jh-mute">{advice[0].toUpperCase()}{advice.slice(1)}</span>}
                  </span>
                  {!withheld && <AllowBtn kind="fact" value={c.value} />}
                  {c.kind === "ask-first" && c.id && uid && app && <button type="button" disabled={busy} onClick={() => approve(c.id!)} className="quiet shrink-0 text-xs"><Word k="kit.facts.use-it-for-this-application" /></button>}
                </li>
              );
            })}
            {result.forbidden.map((f) => <li key={`x:${f}`}><span className="font-mono text-xs text-jh-mute">forbidden phrase</span> <span className="text-jh-ink">{f}</span> <span className="text-xs text-jh-mute"><Word k="kit.facts.on-your-fact-rules-list" /></span></li>)}
          </ul>
          <p className="text-xs text-jh-mute"><Word k="kit.facts.build-again-so-the-tailoring-drops" />{" "}<Link href="/cv" className="link text-xs"><Word k="kit.facts.your-cv" /></Link> or proof points. Allow one only when it&rsquo;s true and you can back it up. All rules: <Link href="/cv?section=cv-facts" className="link text-xs"><Word k="kit.facts.cv-fact-rules" /></Link>.</p>
        </>
      )}
      {result.verdict === "warn" && <p className="text-sm font-semibold text-jh-ink">Fact check passed with warnings — read these before you send it.</p>}
      {result.verdict !== "pass" && (result.warnings.length > 0 || result.advisoryFacts.length > 0 || result.coverage || dashes.length > 0) && (
        <ul className="space-y-1 text-xs text-jh-body">
          {dashes.length > 0 && <li><Word k="kit.facts.long-dash-in-wording-that-isnt" v={{ list: dashes.join(", ") }} /></li>}
          {result.warnings.map((w) => <li key={`w:${w}`}><Word k="kit.facts.warning-phrase-your-fact-rules" v={{ warning: w }} /></li>)}
          {result.advisoryFacts.map((c) => (
            <li key={`a:${c.kind}:${c.value}`}>
              {c.kind === "drift" ? <Word k="kit.facts.possible-change-of-meaning" v={{ value: c.value }} /> : `Unsourced ${KIND[c.kind] ?? c.kind}: ${c.value}`}
              {c.sourceLine && <span className="block text-jh-mute"><Word k="kit.facts.your-cv-says" v={{ line: c.sourceLine }} /></span>}
            </li>
          ))}
          {result.coverage && <li><Word k="kit.facts.not-checked" v={{ message: result.coverage.message }} /></li>}
        </ul>
      )}
      {(approved.length > 0 || result.staleAsk.length > 0) && (
        <ul className="space-y-1 text-xs text-jh-mute">
          {approved.map((w) => <li key={w.id} className="flex items-center gap-2"><Word k="kit.facts.ask-first-entry-used-for-this" />{" "}<span className="text-jh-body">{w.title}</span>{uid && app && <button type="button" disabled={busy} onClick={() => revoke(w.id)} className="quiet text-xs"><Word k="kit.facts.stop-using-it" /></button>}</li>)}
          {result.staleAsk.map((id) => <li key={id} className="flex items-center gap-2"><Word k="kit.facts.an-approval-no-longer-matches-one" v={{ id }} />{uid && app && <button type="button" disabled={busy} onClick={() => revoke(id)} className="quiet text-xs"><Word k="kit.facts.remove" /></button>}</li>)}
        </ul>
      )}
      {allowed.length > 0 && (
        <details className="text-xs text-jh-mute">
          <summary className="cursor-pointer">{allowed.length} allowed exception{allowed.length === 1 ? "" : "s"}</summary>
          <ul className="mt-1 space-y-1">
            {allowed.map((a) => (
              <li key={`${a.kind}:${a.value}`} className="flex items-center gap-2"><span className="text-jh-body">{a.value}</span>{uid && <button type="button" disabled={busy} onClick={() => void save(removePatch(workbook, a.kind, a.value))} aria-label={`Remove ${a.value}`} className="quiet"><X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></button>}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

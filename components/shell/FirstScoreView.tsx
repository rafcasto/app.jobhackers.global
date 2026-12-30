"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Compass, FileText, ShieldCheck, Sparkles, X } from "lucide-react";
import { FIRST_SCORE_EVENT, FIRST_SCORE_SEEN_KEY, extractWhy, type EvaluationDone } from "@/lib/pipeline/firstScore";
import { appHref } from "@/lib/pipeline/routes";
import { APPLY_MIN } from "@/lib/pipeline/stages";
import CompanyLogo from "./CompanyLogo";
import { ToolsWord as Word } from "@/components/pipeline/Words";

const seen = () => { try { return localStorage.getItem(FIRST_SCORE_SEEN_KEY) === "1"; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(FIRST_SCORE_SEEN_KEY, "1"); } catch { /* blocked storage: this visit only */ } };

// career-ops' web first-score view (components/explore/first-score-view.tsx): once, the first time an evaluation
// completes, the why is the hero — a sentence that read this CV against this job — and the score is large but
// secondary. Dismissing (close, Escape, a click outside) counts as seen; it never comes back.
export default function FirstScoreView() {
  const router = useRouter();
  const [done, setDone] = useState<EvaluationDone | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = (e: Event) => { if (!seen()) setDone((cur) => cur ?? (e as CustomEvent<EvaluationDone>).detail); };
    window.addEventListener(FIRST_SCORE_EVENT, on);
    return () => window.removeEventListener(FIRST_SCORE_EVENT, on);
  }, []);

  const close = () => { markSeen(); setDone(null); };
  const open = !!done;
  // upstream's a11y: focus into the card, trap Tab, Escape closes, focus returns.
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => panelRef.current?.querySelector<HTMLElement>("a, button")?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { markSeen(); setDone(null); return; }
      if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); window.clearTimeout(timer); prev?.focus?.(); };
  }, [open]);

  if (!done) return null;
  const why = extractWhy(done.report);
  const tone = done.score == null ? "text-jh-mute" : done.score >= APPLY_MIN ? "text-rb-green-dark" : done.score >= 3.5 ? "text-jh-ink" : "text-jh-red";
  const legitOk = done.legitimacy ? /high|verified|legit/i.test(done.legitimacy) : false;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-jh-ink/40 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Your first score" onClick={close}>
      <div ref={panelRef} className="relative w-full max-w-[34rem] overflow-hidden rounded-md border border-jh-line bg-white shadow-jh-3" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 rounded-sm p-1.5 text-jh-mute hover:text-jh-ink"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
        <div className="px-7 pb-7 pt-8">
          <p className="font-mono text-xs uppercase tracking-widest text-jh-ink"><span className="text-jh-mute">{"//"}</span>{" "}<Word k="tools.first.your-first-score" /></p>
          <div className="mt-4 flex items-start gap-4">
            <CompanyLogo name={done.company} size={36} className="mt-1" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-2xl leading-tight text-jh-ink">{done.role || done.company}</h2>
              {done.role && <p className="truncate text-sm text-jh-mute">{done.company}</p>}
            </div>
            {done.score != null && (
              <div className="shrink-0 text-right">
                <div className={`font-mono text-5xl font-semibold leading-none tabular-nums ${tone}`}>{done.score.toFixed(1)}</div>
                <div className="text-xs uppercase tracking-wide text-jh-mute"><Word k="tools.first.5-fit" /></div>
              </div>
            )}
          </div>
          <blockquote className="mt-5 border-l-2 border-jh-ink/30 pl-4 font-display text-xl leading-snug text-jh-ink">
            <Sparkles className="mb-1 inline h-4 w-4" strokeWidth={1.5} aria-hidden /> {why}
          </blockquote>
          {done.legitimacy && (
            <p className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${legitOk ? "border-rb-green-dark/30 text-rb-green-dark" : "border-jh-line text-jh-body"}`}>
              <ShieldCheck className="h-3 w-3" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.first.legitimacy" v={{ legitimacy: done.legitimacy }} />
            </p>
          )}
          <p className="mt-5 text-xs text-jh-mute">Finding roles is free — the scan reads your portals at zero tokens. The evaluation is the AI step.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => { close(); router.push(appHref(done.id, "evaluation")); }} className="btn-primary btn-sm"><FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.first.see-the-full-report" /></button>
            <button type="button" onClick={() => { close(); router.push("/explore"); }} className="btn-secondary btn-sm"><Compass className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.first.find-more-like-this" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import type { RadarState } from "@/lib/pipeline/roleRadarTypes";

type Excerpt = { text: string; start: number; end: number } | null;
const when = (v: string | null | undefined) => (v ? new Date(v).toLocaleString() : "Capture date unknown");

// career-ops' Role Change Radar (web role-change-radar.tsx): has this posting changed since you saved it? Save a
// baseline, check the public posting (or paste the latest text), and read what changed, passage by passage and grouped
// by what it touches — pay, work arrangement, experience, location… A blocked or partial capture is refused, never
// compared; an unreachable posting does not mean the job closed.
export default function RoleChangeRadar({ id, company, role, user }: { id: string; company: string; role: string; user: { getIdToken: () => Promise<string> } | null }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<RadarState | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [source, setSource] = useState<"public" | "paste">("public");
  const [text, setText] = useState("");
  const [selected, setSelected] = useState("");

  async function act(action: "load" | "check" | "baseline" | "review", comparisonId?: string) {
    if (pending.current || !user) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/role-radar", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ id, action, source, text, comparisonId }) });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "Unable to check");
      setState(data as RadarState);
      if (action !== "review") setSelected((data as RadarState).comparisons.at(-1)?.id || "");
      setNotice(action === "load" ? "Showing saved results. No new check has run." : action === "review" ? "Comparison marked reviewed." : data.lastCheck?.status === "success" ? `Check completed ${when(data.lastCheck.at)}.` : data.lastCheck?.status === "baseline-saved" ? "Baseline saved for future checks." : "");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to check"); }
    finally { pending.current = false; setBusy(false); }
  }

  const comparison = state?.comparisons.find((c) => c.id === selected);
  const latest = state?.captures.find((c) => c.hash === comparison?.captureHash && c.source === comparison?.source);
  const failure = error || (state?.lastCheck?.status === "failed" ? state.lastCheck.error ?? "" : "");
  return (
    <section className="card p-4" aria-labelledby="radar-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="radar-title" className="font-display text-[15px] font-semibold text-jh-ink">Role Change Radar</h2><p className="text-sm text-jh-mute">Has the posting changed since you saved it?</p></div>
        <button type="button" className="btn-secondary btn-sm" disabled={busy || !user} aria-expanded={open} aria-controls="radar-panel" onClick={() => { setOpen(!open); if (!open) void act("load"); }}>Check for changes</button>
      </div>
      {open && (
        <div id="radar-panel" className="mt-4 space-y-4" aria-busy={busy}>
          <p className="text-sm text-jh-mute">{role} · {company}</p>
          <p role="status" className="text-sm text-jh-body">{busy ? "Checking…" : notice}</p>
          {failure && <div role="alert" className="space-y-1 rounded-sm border border-jh-line p-3 text-sm"><p className="text-jh-red">{failure}</p><p className="text-jh-mute">Try pasting the complete posting. An inaccessible posting does not prove that the job closed.</p>{comparison && <p className="font-semibold">Previous successful result is shown below; it is not a new check.</p>}</div>}
          {state && <>
            {state.baseline
              ? <div className="text-sm text-jh-mute"><p>{state.baseline.basis} · {when(state.baseline.capturedAt)}</p><p className="break-words">Source: {state.baseline.source}</p>{state.baseline.chronologyUncertain && <p>The date this description was saved is not known, so this is not a verified application-time snapshot.</p>}</div>
              : <p className="text-sm text-jh-body">No baseline. A historical comparison is unavailable. Save the current description as a baseline for future checks.</p>}
            <fieldset disabled={busy} className="space-y-3">
              <legend className="mb-2 text-sm font-semibold text-jh-ink">Latest description source</legend>
              <label className="mr-4 inline-flex items-center gap-2 text-sm"><input type="radio" name={`radar-source-${id}`} checked={source === "public"} onChange={() => setSource("public")} />Fetch public posting</label>
              <label className="inline-flex items-center gap-2 text-sm"><input type="radio" name={`radar-source-${id}`} checked={source === "paste"} onChange={() => setSource("paste")} />Paste text</label>
              {source === "paste" && <div><label htmlFor="radar-text" className="label">Complete latest job description</label><textarea id="radar-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={59999} rows={8} className="field" /><p className="mt-1 text-xs text-jh-mute">Text you paste is not independently verified. Confirm it belongs to this job. Minimum 100 characters.</p></div>}
              <button type="button" className="btn-primary btn-sm" disabled={busy || (source === "paste" && text.trim().length < 100)} onClick={() => void act(state.baseline ? "check" : "baseline")}>{state.baseline ? "Compare with baseline" : "Save current description as baseline"}</button>
            </fieldset>
            {state.baseline && !comparison && <p className="text-sm text-jh-mute">Ready to check. The preserved baseline will not be overwritten.</p>}
            {state.comparisons.length > 0 && <div><label htmlFor="radar-history" className="label">Comparison history</label><select id="radar-history" value={selected} onChange={(e) => setSelected(e.target.value)} className="field h-9 py-0 text-sm">{[...state.comparisons].reverse().map((c) => <option key={c.id} value={c.id}>{when(c.checkedAt)} · {c.changes.length} changes · {c.reviewedAt ? "Reviewed" : "Unreviewed"}</option>)}</select></div>}
            {comparison && latest && (
              <div className="space-y-3">
                <h3 className="font-semibold text-jh-ink">{comparison.changes.length ? `${comparison.changes.length} changed passages` : "No textual changes detected"}</h3>
                <p className="break-words text-sm text-jh-mute">Latest capture: {when(latest.capturedAt)} · {latest.source}</p>
                <p className="text-sm text-jh-mute">Comparison: {when(comparison.checkedAt)} · {comparison.reviewedAt ? `Reviewed ${when(comparison.reviewedAt)}` : "Unreviewed"}</p>
                {comparison.warnings.map((w) => <p key={w} className="text-sm text-amber-800">{w}</p>)}
                {[...new Set(comparison.changes.flatMap((c) => c.categories))].map((category) => (
                  <section key={category} aria-label={category} className="space-y-2">
                    <h4 className="text-sm font-semibold text-jh-ink">{category}</h4>
                    {comparison.changes.map((change, i) => change.categories.includes(category) && (
                      <div key={i} className="rounded-sm border border-jh-line p-3 text-sm">
                        <p className="mb-2 font-semibold">{change.summary}</p>
                        <div className="grid gap-3 sm:grid-cols-2">{(["before", "after"] as const).map((side) => { const ex = change[side] as Excerpt; return <div key={side}><p className="text-xs text-jh-mute">{side === "before" ? "Before" : "After"}{ex ? ` · characters ${ex.start}–${ex.end}` : ""}</p><pre className="whitespace-pre-wrap break-words font-body">{ex?.text || "Not stated in this passage"}</pre></div>; })}</div>
                      </div>
                    ))}
                  </section>
                ))}
                <details className="rounded-sm border border-jh-line p-3"><summary className="cursor-pointer text-sm font-semibold">Full text comparison</summary><div className="mt-3 grid min-w-0 gap-4 sm:grid-cols-2"><div className="min-w-0"><h4 className="text-sm font-semibold">Baseline</h4><pre className="whitespace-pre-wrap break-words font-body text-sm">{state.baseline?.text}</pre></div><div className="min-w-0"><h4 className="text-sm font-semibold">Latest</h4><pre className="whitespace-pre-wrap break-words font-body text-sm">{latest.text}</pre></div></div></details>
                <button type="button" className="btn-secondary btn-sm" disabled={busy || !!comparison.reviewedAt} onClick={() => void act("review", comparison.id)}>{comparison.reviewedAt ? "Reviewed" : "Mark comparison reviewed"}</button>
              </div>
            )}
          </>}
        </div>
      )}
    </section>
  );
}

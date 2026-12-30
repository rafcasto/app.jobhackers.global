"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { linkedInOffers, planLinkedInImport } from "@/lib/discover/careerops/linkedin/linkedin-import.mjs";
import { SCORE_BATCH, SCORE_PER_SCAN } from "@/lib/discover/candidates";
import type { ScoreResult } from "@/app/api/discover/score/route";
import { useText } from "@/components/text/TextProvider";
import { ADDING_TEXT } from "@/lib/text/adding";

// career-ops' LinkedIn job alerts (web linkedin-paste, linkedin-import.mjs): paste an alert email, a saved .eml or a
// list of LinkedIn job links; upstream's own parser (vendored verbatim) finds every posting, drops the ones already
// tracked, and reads title, company and location from the lines above each link. Each new one then goes through the
// pipeline step every new role here takes (liveness, triage) — 3.5 or more lands in the inbox, the rest under Needs
// review. The scan's title filters do not apply: you picked these. No Google account, nothing read from your mail.
export default function LinkedInPaste({ user, today, seenUrls }: { user: { getIdToken: () => Promise<string> } | null; today: string; seenUrls: string[] }) {
  const tx = useText(ADDING_TEXT);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(body: string) {
    if (!user || busy || !body.trim()) return;
    setError(""); setMessage("");
    const plan = planLinkedInImport(body, seenUrls.join("\n"));
    if (plan.error || plan.added.length === 0) { (plan.error ? setError : setMessage)(plan.message); return; }
    const offers = linkedInOffers(plan.added, body).slice(0, SCORE_PER_SCAN);
    const roles = offers.map((o: { url: string; company: string; title: string; location: string; source: string }) => ({ url: o.url, company: o.company, role: o.title, location: o.location, postedAt: null, source: o.source }));
    const results: ScoreResult[] = [];
    setBusy({ done: 0, total: roles.length });
    try {
      for (let i = 0; i < roles.length; i += SCORE_BATCH) {
        const token = await user.getIdToken();
        const res = await fetch("/api/discover/score", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ roles: roles.slice(i, i + SCORE_BATCH), today, explicit: true }) });
        if (!res.ok) throw new Error((await res.text()) || `Quick score answered ${res.status}.`);
        results.push(...((await res.json()) as { results: ScoreResult[] }).results);
        setBusy({ done: Math.min(i + SCORE_BATCH, roles.length), total: roles.length });
      }
      const n = (s: ScoreResult["status"]) => results.filter((r) => r.status === s).length;
      const inbox = n("inbox"), review = n("decide"), closed = n("closed"), failed = n("error"), already = plan.already.length + n("duplicate");
      const parts = [
        `${roles.length} LinkedIn job${roles.length === 1 ? "" : "s"} read`,
        inbox ? `${inbox} in your inbox` : "",
        review ? `${review} under Needs review` : "",
        closed ? `${closed} already closed` : "",
        failed ? `${failed} couldn't get a quick score (retry from Needs review)` : "",
        already ? `${already} already in your list` : "",
        plan.added.length > roles.length ? `${plan.added.length - roles.length} left over — paste them again` : "",
      ].filter(Boolean);
      setMessage(`${parts.join(" · ")}.`);
      setText((cur) => (cur === body ? "" : cur));
    } catch (e) {
      setError(results.length ? `Stopped after ${results.length} — ${e instanceof Error ? e.message : "the quick score didn't complete"}. The ones done are saved; paste again for the rest.` : e instanceof Error ? e.message : "Could not add those jobs. Nothing was saved.");
    } finally { setBusy(null); }
  }

  return (
    <section className="card p-4" aria-label="LinkedIn job alerts">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span><span className="block font-display text-ui font-semibold text-jh-ink">{tx("adding.linkedin.linkedin-job-alerts")}</span><span className="block text-sm text-jh-mute">{tx("adding.linkedin.paste-an-alert-email-and-its")}</span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-jh-mute transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="max-w-prose text-sm text-jh-mute">Open a LinkedIn job alert. Select all, copy, and paste it here. Each new job is triaged like a scan&rsquo;s — one small AI call each, up to {SCORE_PER_SCAN} a paste. You do not need a Google account.</p>
          <textarea className="field" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("adding.linkedin.paste-the-alert-email-or-a")} aria-label="LinkedIn alert email or job links" />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void submit(text)} disabled={!!busy || !text.trim() || !user} className="btn-primary btn-sm">{busy ? tx("adding.linkedin.scoring", { done: String(busy.done), total: String(busy.total) }) : tx("adding.linkedin.add-these-jobs")}</button>
            <label className="cursor-pointer text-sm text-jh-mute">
              {tx("adding.linkedin.or-choose-a-saved-email")}
              <input type="file" accept=".eml,.txt,.mbox,text/plain,message/rfc822" className="sr-only" disabled={!!busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  void file.text().then((contents) => { setText(contents); return submit(contents); }, () => { setMessage(""); setError("Could not read that file. Copy the email text and paste it here."); });
                }} />
            </label>
          </div>
          {message && <p role="status" className="text-sm text-jh-body">{message}</p>}
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        </div>
      )}
    </section>
  );
}

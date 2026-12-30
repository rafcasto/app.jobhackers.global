"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { CoverageResponse } from "@/app/api/coverage-check/route";
import { useText } from "@/components/text/TextProvider";
import { NORTH_TEXT } from "@/lib/text/north";

// career-ops' coverage-check.mjs on Portals: you found a posting by hand — why didn't the scan surface it, and which one
// Portals change would have? Zero tokens; it proposes and you decide.
/** `bare`: no card chrome — it sits inside a shared card (CompassPage). */
export default function CoverageCheck({ bare = false }: { bare?: boolean } = {}) {
  const tx = useText(NORTH_TEXT);
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ url: "", company: "", title: "", location: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verdict, setVerdict] = useState<CoverageResponse | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true); setError(""); setVerdict(null);
    try {
      const res = await fetch("/api/coverage-check", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify(form) });
      if (!res.ok) throw new Error((await res.text()) || `The check answered ${res.status}.`);
      setVerdict((await res.json()) as CoverageResponse);
    } catch (err) { setError(err instanceof Error ? err.message : "The check failed."); }
    finally { setBusy(false); }
  }

  return (
    <section className={bare ? "px-6 py-4" : "card p-4"} aria-label="Coverage check">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span><span className="block font-display text-ui font-semibold text-jh-ink">{tx("north.companies.found-a-posting-the-scan-missed")}</span><span className="block text-sm text-jh-mute">See why, and the one Target companies change that would have caught it — no AI, nothing changes for you.</span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-jh-mute transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <form onSubmit={check} className="mt-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input className="field h-10 py-0 sm:col-span-2" value={form.url} onChange={set("url")} placeholder={tx("north.companies.posting-url-https")} aria-label="Posting URL" required />
            <input className="field h-10 py-0" value={form.company} onChange={set("company")} placeholder={tx("north.companies.company")} aria-label="Company" required />
            <input className="field h-10 py-0" value={form.title} onChange={set("title")} placeholder={tx("north.companies.job-title")} aria-label="Job title" required />
            <input className="field h-10 py-0 sm:col-span-2" value={form.location} onChange={set("location")} placeholder={tx("north.companies.location-optional")} aria-label="Location" />
          </div>
          <button type="submit" disabled={busy || !user} className="btn-secondary btn-sm">{busy ? tx("north.companies.checking") : tx("north.companies.check-coverage")}</button>
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
          {verdict && (
            <div className="space-y-2 rounded-sm border border-jh-line p-3" role="status">
              <p className="text-sm"><span className="font-semibold text-jh-ink">{verdict.label[0].toUpperCase() + verdict.label.slice(1)}.</span> <span className="font-mono text-xs text-jh-mute">{verdict.gap}</span></p>
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-jh-body">{verdict.evidence.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="text-sm text-jh-body"><span className="font-semibold text-jh-ink">{tx("north.companies.fix")}</span> {verdict.fix}</p>
            </div>
          )}
        </form>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import type { SponsorResponse } from "@/app/api/sponsor-check/route";
import { fmtDate } from "./shared";

const VERDICT = { licensed: "On the register", ambiguous: "Several register entries match", "not-found": "Not found on this snapshot — unconfirmed" } as const;

// career-ops' sponsor-check.mjs: the UK Skilled Worker sponsor-licence cross-check, against the Home Office's own
// register. A licence is a capability, not an offer; absence is weak evidence, never "they can't sponsor you".
export default function SponsorCheck({ app, pipeline: p }: { app: Application; pipeline: Pipeline }) {
  const [company, setCompany] = useState(app.company);
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<SponsorResponse | null>(null);
  const [error, setError] = useState("");

  async function check() {
    if (!p.user || !company.trim()) return;
    setBusy(true); setError(""); setR(null);
    try {
      const res = await fetch("/api/sponsor-check", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await p.user.getIdToken()}` }, body: JSON.stringify({ company }) });
      if (!res.ok) throw new Error((await res.text()) || `The check answered ${res.status}.`);
      setR((await res.json()) as SponsorResponse);
    } catch (e) { setError(e instanceof Error ? e.message : "The check failed."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <input className="field h-9 w-56 py-0" value={company} onChange={(e) => setCompany(e.target.value)} aria-label="Employer's name to check" />
        <button type="button" onClick={() => void check()} disabled={busy || !p.user || !company.trim()} className="btn-secondary btn-sm">{busy ? "Reading the register…" : "UK sponsor licence?"}</button>
        <span className="text-xs text-jh-mute">For a UK role you&rsquo;d need Skilled Worker sponsorship for. Try the legal name if the brand isn&rsquo;t found.</span>
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {r && (
        <div className="space-y-1.5 rounded-sm border border-jh-line p-3" role="status">
          <p className="font-semibold text-jh-ink">{VERDICT[r.verdict]}{r.verdict === "licensed" ? (r.skilledWorker ? " — Skilled Worker route" : " — not for Skilled Worker") : ""}</p>
          <p className="text-xs text-jh-body">{r.note}</p>
          {r.organisations.length > 0 && (
            <ul className="space-y-0.5 text-xs text-jh-body">{r.organisations.map((o) => (
              <li key={`${o.name}:${o.town}`}><span className="text-jh-ink">{o.name}</span>{o.town ? ` · ${o.town}` : ""}{o.county ? `, ${o.county}` : ""} · {o.routes.join("; ") || "no route published"}{o.ratings.length ? ` · ${o.ratings.join("; ")}` : ""}</li>
            ))}</ul>
          )}
          {r.organisations.length === 0 && (r.candidates?.length ?? 0) > 0 && (
            <ul className="space-y-0.5 text-xs text-jh-body">{r.candidates!.map((o) => (
              <li key={`${o.name}:${o.town}`}><span className="text-jh-ink">{o.name}</span>{o.town ? ` · ${o.town}` : ""} · {o.routes.join("; ") || "no route published"} <span className="text-jh-mute">({o.relation.replace(/-/g, " ")})</span></li>
            ))}</ul>
          )}
          {r.candidateCount > Math.max(r.organisations.length, r.candidates?.length ?? 0) && <p className="text-xs text-jh-mute">{r.candidateCount} matches in all; the first {Math.max(r.organisations.length, r.candidates?.length ?? 0)} shown.</p>}
          <p className="text-xs text-jh-mute">Home Office register{r.register.publishedAt ? ` published ${fmtDate(r.register.publishedAt.slice(0, 10))}` : ""}, {r.register.organisationCount.toLocaleString()} organisations · <a href={r.register.registerPage} target="_blank" rel="noopener noreferrer" className="link text-xs">check it by hand</a>. Advisory only — confirm with the employer before dropping a role.</p>
        </div>
      )}
    </div>
  );
}

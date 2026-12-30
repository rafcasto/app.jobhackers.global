"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import type { SponsorSweepResponse } from "@/app/api/sponsor-check/route";
import { SWEEP_MAX, trackerCompanies } from "@/lib/pipeline/sponsorTracker";
import { STATE_LABEL } from "@/lib/pipeline/stages";
import { appHref } from "@/lib/pipeline/routes";
import { fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

const ORDER = { licensed: 0, ambiguous: 1, "not-found": 2 } as const;

// career-ops' sponsor-check.mjs --tracker: every employer on the tracker (the rows shown) against the Home Office
// register in one pass — annotateCompanies' verdicts and totals, its summary's per-employer line, and its
// UNCONFIRMED footer verbatim. Advisory: nothing is filtered or changed.
export default function SponsorSweep({ pipeline: p, apps }: { pipeline: Pipeline; apps: Application[] }) {
  const tx = useText(BOARD_TEXT);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<SponsorSweepResponse | null>(null);
  const [error, setError] = useState("");
  const employers = useMemo(() => trackerCompanies(apps), [apps]);
  const byName = useMemo(() => new Map(employers.map((e) => [e.company, e])), [employers]);

  async function sweep() {
    if (!p.user || employers.length === 0) return;
    setBusy(true); setError(""); setR(null);
    try {
      const res = await fetch("/api/sponsor-check", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await p.user.getIdToken()}` }, body: JSON.stringify({ companies: employers.slice(0, SWEEP_MAX).map((e) => e.company) }) });
      if (!res.ok) throw new Error((await res.text()) || `The check answered ${res.status}.`);
      setR((await res.json()) as SponsorSweepResponse);
    } catch (e) { setError(e instanceof Error ? e.message : "The check failed."); }
    finally { setBusy(false); }
  }

  const sorted = r ? [...r.employers].sort((a, b) => ORDER[a.verdict] - ORDER[b.verdict] || a.query.localeCompare(b.query)) : [];
  const t = r?.totals;
  const pct = t && t.employers ? Math.round((t.licensed / t.employers) * 100) : 0;
  const footer = r ? r.footer.split("\n").filter((l) => l.trim() && !l.startsWith("Verify by hand")) : [];

  return (
    <section className="card p-4" aria-label="UK sponsor licences">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span><span className="block font-display text-ui font-semibold text-jh-ink">{tx("board.sweep.uk-sponsor-licences")}</span><span className="block text-sm text-jh-mute">Check every employer shown against the Home Office register of Skilled Worker sponsors, in one pass.</span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-jh-mute transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void sweep()} disabled={busy || !p.user || employers.length === 0} className="btn-secondary btn-sm">{busy ? tx("board.sweep.reading-the-register") : `Check ${Math.min(employers.length, SWEEP_MAX)} employer${employers.length === 1 ? "" : "s"}`}</button>
            <span className="text-xs text-jh-mute">{tx("board.sweep.the-rows-shown-one-check-per")}{employers.length > SWEEP_MAX ? ` ${tx("board.sweep.the-first-narrow-the-filter-for", { limit: String(SWEEP_MAX) })}` : ""}</span>
          </div>
          {error && <p role="alert" className="text-jh-red">{error}</p>}
          {r && t && (
            <div className="space-y-3" role="status">
              <p className="text-jh-ink"><span className="font-semibold">{t.licensed}</span>{" "}{tx("board.sweep.of-licensed-ambiguous-unconfirmed-of-the", { employers: String(t.employers), pct: String(pct), ambiguous: String(t.ambiguous), notFound: String(t.notFound), licensedSkilledWorker: String(t.licensedSkilledWorker) })}{t.licensedOtherRouteOnly ? tx("board.sweep.do-not", { licensedOtherRouteOnly: String(t.licensedOtherRouteOnly) }) : ""}.</p>
              <ul className="rows">
                {sorted.map((e) => {
                  const o = e.organisations[0];
                  const detail = e.verdict === "licensed"
                    ? `${o?.name ?? e.query}${o?.ratings?.length ? ` (${o.ratings.join("; ")})` : ""}${e.skilledWorker ? "" : ` — not Skilled Worker: ${o?.routes.join("; ") || "no route published"}`}`
                    : e.verdict === "ambiguous" ? `${e.candidateCount} candidates, none confirmed${e.candidates.length ? `: ${e.candidates.slice(0, 3).map((c) => `${c.name}${c.town ? `, ${c.town}` : ""}`).join(" · ")}` : e.organisations.length ? `: ${e.organisations.slice(0, 3).map((c) => `${c.name}${c.town ? `, ${c.town}` : ""}`).join(" · ")}` : ""}`
                    : "Not on this snapshot — unconfirmed";
                  const rows = byName.get(e.query)?.rows ?? [];
                  return (
                    <li key={e.query} className="space-y-0.5 py-2">
                      <p><span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-xs ${e.verdict === "licensed" ? (e.skilledWorker ? "bg-rb-green-soft text-rb-green-dark" : "bg-jh-mist text-jh-body") : e.verdict === "ambiguous" ? "bg-jh-mist text-jh-body" : "border border-jh-line text-jh-mute"}`}>{e.verdict === "licensed" ? (e.skilledWorker ? tx("board.sweep.licensed") : tx("board.sweep.other-route")) : e.verdict === "ambiguous" ? tx("board.sweep.ambiguous") : tx("board.sweep.unconfirmed")}</span><span className="font-medium text-jh-ink">{e.query}</span></p>
                      <p className="text-xs text-jh-body">{detail}</p>
                      {rows.length > 0 && <p className="text-xs text-jh-mute">{rows.map((a, i) => <span key={a.id}>{i > 0 && " · "}<Link href={appHref(a.id)} className="quiet text-xs">{a.role}</Link> ({STATE_LABEL[a.state]})</span>)}</p>}
                    </li>
                  );
                })}
              </ul>
              <div className="space-y-1 rounded-sm border border-jh-line p-3 text-xs text-jh-body">
                {footer.map((l, i) => <span key={i}>{l} </span>)}
                <p className="pt-1 text-jh-mute">Home Office register{r.register.publishedAt ? ` ${tx("board.sweep.published", { date: fmtDate(r.register.publishedAt.slice(0, 10)) })}` : ""}{tx("board.sweep.organisations", { list: r.register.organisationCount.toLocaleString() })}{" "}<a href={r.register.registerPage} target="_blank" rel="noopener noreferrer" className="link text-xs">check it by hand</a>.</p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

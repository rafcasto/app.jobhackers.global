"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ExternalLink, Upload } from "lucide-react";
import { createDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Workbook } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { warmIntros } from "@/lib/pipeline/warmIntros";
import { fmtDate } from "./shared";

// career-ops' linkedin-join.mjs on Follow-ups: who you already know at the companies in your search. The Connections.csv
// is read here, in your browser, and never stored; only a person you add becomes a contact.
export default function WarmIntros({ pipeline: p }: { pipeline: Pipeline }) {
  const { data: workbook } = useLiveDoc<Workbook>(p.uid ? paths.workbook(p.uid) : null);
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [includeWeak, setIncludeWeak] = useState(false);
  const [scope, setScope] = useState<"all" | "tracker" | "portals">("all");
  const [since, setSince] = useState("");
  const [added, setAdded] = useState<Set<string>>(new Set());
  const result = useMemo(() => (csv ? warmIntros(csv, p.applications, workbook, p.contacts, { includeWeak, scope, since: /^\d{4}$/.test(since) ? Number(since) : null }) : null), [csv, p.applications, workbook, p.contacts, includeWeak, scope, since]);

  async function load(f: File) { setCsv(await f.text().catch(() => "")); setFileName(f.name); setAdded(new Set()); }
  async function addContact(company: string, appId: string | null, c: { name: string; title: string; linkedin: string; email: string | null }) {
    if (!p.uid) return;
    await createDoc(paths.contacts(p.uid), { name: c.name, company, type: "peer", title: c.title, linkedin: c.linkedin, email: c.email ?? "", applicationId: appId, notes: "From your LinkedIn connections" });
    setAdded((s) => new Set(s).add(`${c.name}::${company}`));
  }

  return (
    <section className="card p-4" aria-label="Warm intros">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span><span className="block font-display text-ui font-semibold text-jh-ink">Who do you know there?</span><span className="block text-sm text-jh-mute">Your LinkedIn connections, matched against the companies on your tracker and in Companies & boards — read in your browser, never stored.</span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-jh-mute transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-jh-mute">LinkedIn › Settings › Data privacy › Get a copy of your data › Connections. Unzip it and choose <span className="font-mono">Connections.csv</span>.</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-secondary btn-sm inline-flex cursor-pointer"><Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {fileName ? "Choose another file" : "Choose Connections.csv"}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} />
            </label>
            {fileName && <span className="font-mono text-xs text-jh-mute">{fileName}</span>}
          </div>
          {result && (
            <>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <select className="field h-9 w-auto py-0" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} aria-label="Which companies">
                  <option value="all">Tracker and Companies & boards</option><option value="tracker">Only the tracker</option><option value="portals">Only Companies & boards</option>
                </select>
                <label className="flex items-center gap-2"><input type="checkbox" checked={includeWeak} onChange={(e) => setIncludeWeak(e.target.checked)} /> Include weak matches</label>
                <label className="flex items-center gap-2">Connected since <input className="field h-9 w-20 py-0" value={since} onChange={(e) => setSince(e.target.value)} placeholder="2020" inputMode="numeric" aria-label="Connected since year" /></label>
              </div>
              {result.quality.noHeader ? <p role="alert" className="text-sm text-jh-red">That file has no &ldquo;First Name, Last Name, …, Company&rdquo; header — is it LinkedIn&rsquo;s Connections.csv?</p> : (
                <p className="text-xs text-jh-mute">{result.matchedConnections} of {result.connectionCount} connections work at {result.targets.length} of your {result.targetCount} companies.{result.quality.noCompany ? ` ${result.quality.noCompany} have no company on LinkedIn.` : ""}{result.skipped.length ? ` ${result.skipped.length} unnamed compan${result.skipped.length === 1 ? "y" : "ies"} skipped.` : ""}</p>
              )}
              <ul className="space-y-3">
                {result.targets.map((t) => (
                  <li key={`${t.source}:${t.company}`} className="space-y-1.5 rounded-sm border border-jh-line p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm"><span className="font-semibold text-jh-ink">{t.company}</span> <span className="text-jh-mute">— {t.tracker ? <Link href={appHref(t.tracker.appId)} className="link text-sm">{t.tracker.role} · {t.tracker.status}</Link> : "in Companies & boards, no application yet"}</span></p>
                      <a href={t.secondDegreeSearch} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1 text-xs">2nd-degree on LinkedIn <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden /></a>
                    </div>
                    <ul className="space-y-1">
                      {t.connections.map((c) => {
                        const done = c.alreadyInPhonebook || added.has(`${c.name}::${t.company}`);
                        return (
                          <li key={`${c.name}:${c.linkedin}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="min-w-0">
                              {c.linkedin ? <a href={c.linkedin} target="_blank" rel="noopener noreferrer" className="link text-sm">{c.name}</a> : <span className="text-jh-ink">{c.name}</span>}
                              <span className="text-jh-mute"> · {c.title || "—"}{c.linkedinCompany !== t.company ? ` at ${c.linkedinCompany}` : ""}{c.connectedOn ? ` · since ${fmtDate(c.connectedOn)}` : ""}</span>
                              {c.match !== "exact" && <span className="ml-1 font-mono text-xs text-jh-mute">{c.match}</span>}
                            </span>
                            {done ? <span className="inline-flex items-center gap-1 text-xs text-jh-mute"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> In your contacts</span>
                              : <button type="button" onClick={() => void addContact(t.company, t.tracker?.appId ?? null, c)} className="quiet text-xs">Add as contact</button>}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
              {!result.quality.noHeader && result.targets.length === 0 && <p className="text-sm text-jh-mute">Nobody in your connections works at a company in your search{includeWeak ? "" : " (strong matches only — try including weak ones)"}. The 2nd-degree search on LinkedIn is the next step.</p>}
              <p className="text-xs text-jh-mute">Matching: exact or strong (only generic words like &ldquo;Inc&rdquo; or &ldquo;Software&rdquo; differ) by default; weak (some shared name) is opt-in — check both names before reaching out. Who you know never changes a score.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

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
import { useText } from "@/components/text/TextProvider";
import { ROLE_TEXT } from "@/lib/text/role";

// career-ops' linkedin-join.mjs on Follow-ups: who you already know at the companies in your search. The Connections.csv
// is read here, in your browser, and never stored; only a person you add becomes a contact.
export default function WarmIntros({ pipeline: p }: { pipeline: Pipeline }) {
  const tx = useText(ROLE_TEXT);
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
        <span><span className="block font-display text-ui font-semibold text-jh-ink">{tx("role.intros.who-do-you-know-there")}</span><span className="block text-sm text-jh-mute">Your LinkedIn connections, matched against the companies on your tracker and in Target companies — read in your browser, never stored.</span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-jh-mute transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-jh-mute">{tx("role.intros.linkedin-settings-data-privacy-get-a")}{" "}<span className="font-mono">{tx("role.intros.connections-csv")}</span>.</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-secondary btn-sm inline-flex cursor-pointer"><Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {fileName ? tx("role.intros.choose-another-file") : tx("role.intros.choose-connections-csv")}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} />
            </label>
            {fileName && <span className="font-mono text-xs text-jh-mute">{fileName}</span>}
          </div>
          {result && (
            <>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <select className="field h-9 w-auto py-0" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} aria-label="Which companies">
                  <option value="all">{tx("role.intros.tracker-and-target-companies")}</option><option value="tracker">{tx("role.intros.only-the-tracker")}</option><option value="portals">{tx("role.intros.only-target-companies")}</option>
                </select>
                <label className="flex items-center gap-2"><input type="checkbox" checked={includeWeak} onChange={(e) => setIncludeWeak(e.target.checked)} />{" "}{tx("role.intros.include-weak-matches")}</label>
                <label className="flex items-center gap-2">{tx("role.intros.connected-since")}{" "}<input className="field h-9 w-20 py-0" value={since} onChange={(e) => setSince(e.target.value)} placeholder="2020" inputMode="numeric" aria-label="Connected since year" /></label>
              </div>
              {result.quality.noHeader ? <p role="alert" className="text-sm text-jh-red">{tx("role.intros.that-file-has-no-first-name")}</p> : (
                <p className="text-xs text-jh-mute">{tx("role.intros.of-connections-work-at-of-your", { matched: String(result.matchedConnections), total: String(result.connectionCount), count: String(result.targets.length), companies: String(result.targetCount) })}{result.quality.noCompany ? ` ${tx("role.intros.have-no-company-on-linkedin", { number: String(result.quality.noCompany) })}` : ""}{result.skipped.length ? ` ${result.skipped.length} unnamed compan${result.skipped.length === 1 ? "y" : "ies"} skipped.` : ""}</p>
              )}
              <ul className="space-y-3">
                {result.targets.map((t) => (
                  <li key={`${t.source}:${t.company}`} className="space-y-1.5 rounded-sm border border-jh-line p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm"><span className="font-semibold text-jh-ink">{t.company}</span> <span className="text-jh-mute">— {t.tracker ? <Link href={appHref(t.tracker.appId)} className="link text-sm">{t.tracker.role} · {t.tracker.status}</Link> : tx("role.intros.in-target-companies-no-application-yet")}</span></p>
                      <a href={t.secondDegreeSearch} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1 text-xs">{tx("role.intros.2nd-degree-on-linkedin")}{" "}<ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden /></a>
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
                            {done ? <span className="inline-flex items-center gap-1 text-xs text-jh-mute"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />{" "}{tx("role.intros.in-your-contacts")}</span>
                              : <button type="button" onClick={() => void addContact(t.company, t.tracker?.appId ?? null, c)} className="quiet text-xs">{tx("role.intros.add-as-contact")}</button>}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
              {!result.quality.noHeader && result.targets.length === 0 && <p className="text-sm text-jh-mute">{tx("role.intros.nobody-in-your-connections-works-at")}{includeWeak ? "" : ` ${tx("role.intros.strong-matches-only-try-including-weak")}`}{tx("role.intros.the-2nd-degree-search-on-linkedin")}</p>}
              <p className="text-xs text-jh-mute">{tx("role.intros.matching-exact-or-strong-only-generic")}</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

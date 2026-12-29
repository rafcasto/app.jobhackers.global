"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths } from "@/lib/firestore/db";
import { trackedCompaniesText } from "@/lib/discover/starter";
import type { Workbook } from "@/lib/pipeline/types";
import { Mono } from "@/components/pipeline/shared";
import { useText } from "@/components/text/TextProvider";
import { NORTH_TEXT } from "@/lib/text/north";

type Result = { name: string; found: { vendor: string; slug: string; url: string; openRoles: number } | null; note?: string };

// career-ops' discover mode on Portals: paste company names, see the public ATS board each answers on, tick the ones
// to track — they join Tracked companies as "Company — careers URL" lines (upstream's discover-ats.mjs --write).
/** `bare`: no card chrome — it sits inside a shared card (CompassPage). */
export default function DiscoverByName({ workbook, bare = false }: { workbook: Workbook | null; bare?: boolean }) {
  const tx = useText(NORTH_TEXT);
  const { user } = useAuth();
  const [names, setNames] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function find() {
    if (!user) return;
    setBusy(true); setError(null); setNote(null); setResults(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/discover/names", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ names: names.split("\n").map((n) => n.trim()).filter(Boolean) }) });
      if (!res.ok) throw new Error((await res.text()) || `The probe answered ${res.status}.`);
      const r = (await res.json()) as { results: Result[] };
      setResults(r.results); setPicked(new Set(r.results.filter((x) => x.found).map((x) => x.name)));
    } catch (e) { setError(e instanceof Error ? e.message : "The probe didn't complete."); }
    finally { setBusy(false); }
  }

  async function track() {
    if (!user || !results) return;
    const current = trackedCompaniesText(workbook?.tracked?.companies).text.split("\n").map((l) => l.trim()).filter(Boolean);
    const add = results.filter((r) => r.found && picked.has(r.name) && !current.some((l) => l.toLowerCase().includes(r.found!.url.toLowerCase()))).map((r) => `${r.name} — ${r.found!.url}`);
    if (!add.length) { setNote("Already tracked."); return; }
    await mergeDoc(paths.workbook(user.uid), { tracked: { companies: [...current, ...add].join("\n") } });
    setNote(`${add.length} added to Tracked companies.`); setResults(null); setNames("");
  }

  return (
    <section className={`${bare ? "" : "card "}space-y-3 p-6`} aria-label="Find boards by company name">
      <p className="font-display text-ui font-semibold text-jh-ink">{tx("north.companies.find-boards-by-company-name")}</p>
      <p className="text-sm text-jh-mute">{tx("north.companies.paste-company-names-one-per-line")}</p>
      <textarea className="field" rows={3} value={names} onChange={(e) => setNames(e.target.value)} placeholder={"Linear\nVercel\nCanva"} aria-label="Company names" />
      <div className="flex items-center gap-3">
        <button type="button" onClick={find} disabled={busy || !names.trim()} className="btn-secondary btn-sm"><Search className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy ? tx("north.companies.probing") : tx("north.companies.find-boards")}</button>
        {note && <span className="text-sm text-rb-green-dark" role="status">{note}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {results && (
        <>
          <ol className="rows">{results.map((r) => (
            <li key={r.name} className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-1 py-2 text-sm">
              <input type="checkbox" disabled={!r.found} checked={picked.has(r.name)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(r.name)) n.delete(r.name); else n.add(r.name); return n; })} aria-label={`Track ${r.name}`} />
              <span className="min-w-0"><span className="font-semibold text-jh-ink">{r.name}</span> {r.found ? <span className="text-jh-mute">— {r.found.vendor} · <Mono>{r.found.openRoles}</Mono> open · <span className="font-mono text-xs">{r.found.url}</span></span> : <span className="text-jh-mute">— {r.note}</span>}</span>
            </li>
          ))}</ol>
          <button type="button" onClick={track} disabled={![...picked].some((n) => results.find((r) => r.name === n)?.found)} className="btn-primary btn-sm">{tx("north.companies.track-selected")}</button>
        </>
      )}
    </section>
  );
}

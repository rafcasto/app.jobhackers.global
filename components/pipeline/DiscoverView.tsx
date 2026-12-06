"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Inbox, Radar, X } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { useAuth } from "@/components/AuthProvider";
import { createDoc, mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { Workbook } from "@/lib/pipeline/types";
import type { DiscoverBoard, DiscoverResult } from "@/app/api/discover/route";
import type { BoardJob } from "@/lib/posting/ats";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import { cancelScan, scanStatus, startScan, useExtensionBridge } from "@/lib/extension/bridge";
import { compactScan, discoverResultFromScan, scanSummary, type ScanEngine, type StoredScan } from "@/lib/extension/discoverMap";
import type { ScanProgress } from "@/lib/extension/contract";
import { trackedCompaniesText } from "@/lib/discover/starter";
import { makeScanFilter, scanFilterConfig } from "@/lib/discover/scanFilters";

type Tab = "new" | "boards";
/** A URL, or a bare host like careers.acme.com — the thing on a company line that isn't the name. */
const URL_RE = /^(https?:\/\/\S+|[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?)$/i;
interface Seen { dismissed?: Record<string, string> }

// career-ops' scan, as a page: the tracked companies' careers feeds, read when the member asks, filtered by
// their title keywords, minus what is already on the tracker or was dismissed. The latest result is kept
// (users/{uid}/discover/lastScan — the server scan from here, the extension's from the extension), so the page
// reopens on it. One click puts a role in the inbox (Discovered) and starts career-ops' first pass on it;
// nothing is fully evaluated until the member says so.
export default function DiscoverView() {
  const p = usePipeline();
  const { user } = useAuth();
  const uid = user?.uid;
  const { data: workbook, loading: workbookLoading } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  const { data: seen } = useLiveDoc<Seen>(uid ? paths.discoverSeen(uid) : null);
  const { data: stored } = useLiveDoc<StoredScan>(uid ? paths.discoverLast(uid) : null);
  const [tab, setTab] = useState<Tab>("new");
  // This visit's scan, when there is one; until then the kept scan is the page's result — whichever engine read the boards, here or in the extension.
  const [live, setResult] = useState<DiscoverResult | null>(null);
  const [touched, setTouched] = useState(false);
  const result = live ?? (!touched && stored?.result ? stored.result : null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The browser extension, when it's installed here: a second engine that reads the boards in hidden tabs — the
  // member's own session renders them, so script-drawn lists and signed-in sites read like any other.
  const ext = useExtensionBridge();
  const [browserScan, setBrowserScan] = useState<ScanProgress | null>(null);
  const [liveEngine, setEngine] = useState<ScanEngine | null>(null);
  const engine = liveEngine ?? (!touched && stored?.result ? stored.engine : null);

  const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const parts = (l: string) => l.split(/\s+[—–|]\s+|\s+-\s+/).map((s) => s.trim()).filter(Boolean);
  // The member's tracked companies, or career-ops' starter list until they have saved that section (lib/discover/starter.ts).
  // Nothing until the workbook has loaded, so a member with their own list never sees the starter list flash by.
  const tracked = useMemo(() => workbookLoading ? { text: "", starter: false } : trackedCompaniesText(workbook?.tracked?.companies, { reserve: lines(workbook?.watchlist?.urls).length }), [workbook, workbookLoading]);
  const boards = useMemo(() => {
    const out: { name: string; url: string }[] = [];
    for (const l of lines(tracked.text)) { const ps = parts(l); const url = ps.find((x) => URL_RE.test(x)); if (url) out.push({ name: ps.find((x) => x !== url) ?? hostOf(url), url }); }
    for (const u of lines(workbook?.watchlist?.urls)) out.push({ name: "", url: u });
    return out;
  }, [workbook, tracked]);
  const companiesWithoutUrl = useMemo(() => lines(tracked.text).filter((l) => !parts(l).some((x) => URL_RE.test(x))).length, [tracked]);
  const include = lines(workbook?.roles?.keywords);
  const exclude = lines(workbook?.roles?.exclude);

  // The server's read of the public ATS feeds — the fallback when the extension isn't installed in this browser.
  const scanOnServer = useCallback(async () => {
    if (!user || boards.length === 0) return;
    setScanning(true); setError(null); setEngine("server"); setBrowserScan(null); setTouched(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/discover", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ boards, include, exclude }) });
      if (!res.ok) throw new Error((await res.text()) || `The scan answered ${res.status}.`);
      const r = (await res.json()) as DiscoverResult;
      setResult(r);
      // Kept, so the page reopens on this scan. The extension keeps its own scans through /api/extension/scan.
      if (uid) void mergeDoc(paths.discoverLast(uid), compactScan(r, "server") as unknown as Record<string, unknown>).catch(() => { /* shown anyway */ });
    } catch (e) { setError(e instanceof Error ? e.message : "The scan didn't complete."); }
    finally { setScanning(false); }
  }, [user, uid, boards, include, exclude]);

  const scanInBrowser = useCallback(async () => {
    if (!ext || boards.length === 0) return;
    setError(null); setEngine("browser"); setResult(null); setTouched(true);
    const r = await startScan({ boards: boards.map((b) => ({ name: b.name || hostOf(b.url), url: b.url })), include, exclude });
    if (!r.ok) { setError(r.error); setEngine(null); return; }
    setBrowserScan(r.value); setResult(discoverResultFromScan(r.value));
  }, [ext, boards, include, exclude]);
  // One scan, one button: the extension reads the boards when it's here (it sees everything the server sees, and
  // script-drawn and signed-in pages besides); without it, the server reads the public feeds.
  const scan = ext ? scanInBrowser : scanOnServer;
  // While the extension scans, follow along: its progress becomes the result the tabs below already know how to show.
  const browserBusy = engine === "browser" && !!browserScan && !browserScan.finishedAt;
  const inProgress = scanning || browserBusy;
  useEffect(() => {
    if (!browserBusy) return;
    const t = setInterval(async () => {
      const r = await scanStatus();
      if (!r.ok || !r.value) return;
      setBrowserScan(r.value); setResult(discoverResultFromScan(r.value));
    }, 800);
    return () => clearInterval(t);
  }, [browserBusy]);
  const progress = browserBusy && browserScan ? scanSummary(browserScan) : null;

  const key = (url: string) => url.replace(/\/+$/, "").toLowerCase();
  const onTracker = useMemo(() => new Set(p.applications.map((a) => key(a.url ?? "")).filter(Boolean)), [p.applications]);
  const dismissed = useMemo(() => seen?.dismissed ?? {}, [seen]);
  // career-ops' location filter and posting-age limit (Compass › Scan filters), on whichever engine's result: what
  // fails them is counted, not shown — as scan.mjs counts its filtered_location / filtered_age rows.
  const filters = useMemo(() => scanFilterConfig(workbook), [workbook]);
  const { fresh, hidden } = useMemo(() => {
    const verdict = makeScanFilter(filters);
    const hidden = { location: 0, age: 0 };
    const fresh = (result?.boards ?? []).map((b) => ({ ...b, jobs: b.jobs.filter((j) => {
      if (onTracker.has(key(j.url)) || dismissed[hash(j.url)]) return false;
      const v = verdict(j);
      if (v !== "pass") { hidden[v]++; return false; }
      return true;
    }) })).filter((b) => b.status === "ok" && b.jobs.length > 0);
    return { fresh, hidden };
  }, [result, onTracker, dismissed, filters]);
  const freshCount = fresh.reduce((n, b) => n + b.jobs.length, 0);

  async function addToInbox(b: DiscoverBoard, j: BoardJob) {
    if (!uid) return;
    setBusy(j.url);
    try {
      const ref = await createDoc(paths.applications(uid), { company: b.name, role: j.title, url: j.url, source: b.atsLabel ?? "scan", industry: "", score: null, state: "discovered", stateAt: p.today, discoveredAt: j.postedAt ?? p.today, appliedAt: null, discardReason: null, notes: j.location ? `Location: ${j.location}` : "", triageStatus: "pending", updatedAt: Date.now() });
      await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: "discovered", at: p.today, source: "mode", note: `Found by Discover on ${b.atsLabel}` }); // atsLabel reads "…, read in your browser" for the extension's scan
      // career-ops' first pass on the new row — the server fetches the posting, scores it against the Compass, writes the TRIAGE line on the row.
      if (user) void user.getIdToken().then((token) => fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [ref.id] }) })).catch(() => { /* the row shows "first pass pending"; it can be run again from the row */ });
    } finally { setBusy(null); }
  }
  async function dismiss(j: BoardJob) {
    if (!uid) return;
    await mergeDoc(paths.discoverSeen(uid), { dismissed: { [hash(j.url)]: p.today } });
  }

  const tabs = [
    { key: "new" as Tab, label: "New roles", badge: freshCount ? { n: freshCount, tone: "alert" as const } : undefined },
    { key: "boards" as Tab, label: "Boards", badge: boards.length ? { n: boards.length } : undefined },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="JobHacking" title="Discover" intro="Your tracked companies' careers pages, read when you ask and filtered by your title keywords. What you keep lands in the inbox; what you dismiss never comes back."
        actions={
          <button type="button" onClick={scan} disabled={inProgress || boards.length === 0} className="btn-primary btn-sm" title={ext && !ext.signedIn ? "Connect the extension first — click its icon" : undefined}><Radar className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {inProgress ? "Scanning…" : result ? "Scan again" : "Scan now"}</button>
        } />

      {tracked.starter && (
        <p className="text-sm text-jh-mute" role="note">Scanning the <span className="text-jh-ink">starter list</span>: {lines(tracked.text).length} companies from career-ops&rsquo; defaults, mostly AI and tech. Make it yours under <Link href="/compass/companies?section=tracked" className="link text-sm">Tracked companies</Link>: keep what fits, delete the rest, add your own.</p>
      )}
      {workbookLoading ? null : boards.length === 0 ? (
        <div className="card p-5"><EmptyState title="Nothing to scan yet" body="Add your target companies with their careers page URLs, and the title keywords that say which postings are yours." action={<><Link href="/compass/companies?section=tracked" className="btn-secondary btn-sm">Tracked companies</Link><Link href="/compass/true-north?section=roles" className="btn-secondary btn-sm">Title keywords</Link></>} /></div>
      ) : (
        <>
          <p className="text-sm text-jh-mute">
            <Mono className="text-jh-ink">{boards.length}</Mono> careers page{boards.length === 1 ? "" : "s"}{companiesWithoutUrl > 0 && <> · <Mono>{companiesWithoutUrl}</Mono> tracked compan{companiesWithoutUrl === 1 ? "y" : "ies"} without a URL (not scanned)</>}
            {include.length > 0 ? <> · titles must carry one of <span className="text-jh-ink">{include.join(" · ")}</span></> : <> · <Link href="/compass/true-north?section=roles" className="link text-sm">no title keywords</Link> — every role comes back</>}
            {exclude.length > 0 && <> · dropped: {exclude.join(" · ")}</>}
            {" · "}<Link href="/compass/companies?section=scan-filters" className="link text-sm">{filters.location_filter?.allow?.length ? `roles in ${filters.location_filter.allow.join(" · ")}` : "roles from anywhere"}</Link>{filters.max_posting_age_days > 0 ? `, posted in the last ${filters.max_posting_age_days} days` : ""}
            {(hidden.location > 0 || hidden.age > 0) && <> · hidden: {[hidden.location ? `${hidden.location} elsewhere` : "", hidden.age ? `${hidden.age} older` : ""].filter(Boolean).join(", ")}</>}
          </p>

          {progress && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-jh-mute" role="status">
              <span>Reading in your browser — <Mono className="text-jh-ink">{progress.done}</Mono> of <Mono>{progress.total}</Mono> boards{progress.reading.length ? <> · now {progress.reading.slice(0, 2).join(", ")}</> : null}</span>
              <button type="button" onClick={() => cancelScan()} className="quiet text-sm">Stop</button>
            </p>
          )}
          {engine === "browser" && browserScan?.finishedAt && browserScan.needsPermission.length > 0 && (
            <p className="text-sm text-jh-mute" role="status"><Mono className="text-jh-ink">{browserScan.needsPermission.length}</Mono> site{browserScan.needsPermission.length === 1 ? " wasn't" : "s weren't"} read: the extension needs your OK first. Click its icon → <span className="text-jh-ink">My boards</span> → <span className="text-jh-ink">Allow</span>, then scan again.</p>
          )}
          <Segmented items={tabs} value={tab} onChange={setTab} fill label="Discover views" />
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}

          {tab === "new" && (
            !result ? <div className="card p-5"><EmptyState title="Not scanned yet" body={ext ? "Scan now opens each careers page in a hidden tab in this browser and reads it as you'd see it — lists drawn by script and signed-in sites included." : "Scan now reads every board on Greenhouse, Ashby, Lever, Workable, SmartRecruiters or Workday in a few seconds. Careers pages it can't read stay links you open yourself."} /></div>
            : fresh.length === 0 ? (() => {
                const ok = result.boards.filter((b) => b.status === "ok"), open = ok.reduce((n, b) => n + b.total, 0), matched = ok.reduce((n, b) => n + b.matched, 0);
                const why = ok.length === 0
                  ? { title: "None of your careers pages could be read", body: `Scanned ${fmtDateTime(result.scannedAt)}. Each one says why under Boards — usually the page draws its list with script (nothing in its HTML to read), or it put up a bot wall. Those stay links you open yourself.` }
                  : matched === 0
                  ? { title: `${open} open role${open === 1 ? "" : "s"}, none match your titles`, body: include.length ? `Your title keywords are: ${include.join(" · ")}. Loosen them under True North › Target roles and scan again.` : `Your exclusions dropped every one: ${exclude.join(" · ")}.` }
                  : hidden.location + hidden.age > 0
                  ? { title: `${hidden.location + hidden.age} matching role${hidden.location + hidden.age === 1 ? "" : "s"} hidden by your scan filters`, body: `${[hidden.location ? `${hidden.location} outside the places you keep roles from` : "", hidden.age ? `${hidden.age} posted more than ${filters.max_posting_age_days} days ago` : ""].filter(Boolean).join(" · ")}. Change them under Target companies › Scan filters.` }
                  : { title: "Nothing new", body: `Scanned ${fmtDateTime(result.scannedAt)}. Every matching role is already on your tracker or was dismissed.` };
                return <div className="card p-5"><EmptyState title={why.title} body={why.body} action={ok.length === 0 ? <button type="button" onClick={() => setTab("boards")} className="btn-secondary btn-sm">See the boards</button> : matched === 0 ? <Link href="/compass/true-north?section=roles" className="btn-secondary btn-sm">Title keywords</Link> : hidden.location + hidden.age > 0 ? <Link href="/compass/companies?section=scan-filters" className="btn-secondary btn-sm">Scan filters</Link> : undefined} /></div>;
              })()
            : (
              <div className="space-y-8">
                {fresh.map((b) => (
                  <section key={b.url} className="space-y-3" aria-label={b.name}>
                    <SectionHeading count={`${b.jobs.length} new · ${b.matched} of ${b.total} match`} right={<a href={b.url} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1">{b.atsLabel} <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></a>}>{b.name}</SectionHeading>
                    <ol className="rows">
                      {b.jobs.map((j) => (
                        <li key={j.url} className="row grid-cols-[minmax(0,1fr)_auto]">
                          <a href={j.url} target="_blank" rel="noopener noreferrer" className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                            <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{j.title}</span>
                            <span className="block truncate text-sm text-jh-mute">{[j.location, j.postedAt ? `posted ${fmtDate(j.postedAt)}` : ""].filter(Boolean).join(" · ")}</span>
                          </a>
                          <span className="flex items-center gap-1">
                            <button type="button" onClick={() => addToInbox(b, j)} disabled={busy === j.url} className="btn-secondary btn-sm"><Inbox className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy === j.url ? "Adding…" : "Inbox"}</button>
                            <button type="button" onClick={() => dismiss(j)} className="icon-btn" aria-label={`Dismiss ${j.title}`} title="Not for me — never show again"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
                <p className="text-xs text-jh-mute">Scanned {fmtDateTime(result.scannedAt)}{engine === "browser" ? " in your browser" : ""}{stored && !touched ? " — kept from your last scan" : ""}. Inbox puts the role on the tracker as Discovered and runs the first pass on it; the full evaluation is yours to start from the row.</p>
              </div>
            )
          )}

          {tab === "boards" && (
            <section className="space-y-3" aria-label="Boards">
              <SectionHeading count={boards.length}>Careers pages</SectionHeading>
              <ol className="rows">
                {boards.map((b) => {
                  const r = result?.boards.find((x) => x.url === b.url);
                  return (
                    <li key={b.url} className="row grid-cols-[minmax(0,1fr)_auto]">
                      <span className="min-w-0">
                        <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{b.name || hostOf(b.url)}</span>
                        <span className="block truncate text-sm text-jh-mute">
                          {!r ? (inProgress ? "scanning…" : "not scanned yet") : r.status === "unsupported" ? `Can't read it — ${r.error ?? "not a feed we can read"}. Open it by hand, or paste the ATS board's own URL.` : r.status === "error" ? <span className="text-jh-red">{r.atsLabel ? `${r.atsLabel}: ` : ""}{r.error}</span> : <>{r.atsLabel}{r.note ? ` (${r.note})` : ""} · <Mono className="text-jh-ink">{r.total}</Mono> open · <Mono className="text-jh-ink">{r.matched}</Mono> match your titles</>}
                        </span>
                      </span>
                      <a href={b.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Open ${b.name || b.url}`}><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a>
                    </li>
                  );
                })}
              </ol>
              <p className="text-xs text-jh-mute">Readable feeds: Greenhouse, Ashby, Lever, Workable, SmartRecruiters and Workday — the public job-board APIs. Any other careers page is read the way career-ops&rsquo; scan reads it: the board it embeds, else the page itself as a listing (its posting links and the next few pages), else the vendors tried with the company&rsquo;s name. A page that draws its list with script, or puts up a bot wall, stays a link you open yourself. Edit the list under <Link href="/compass/companies?section=tracked" className="link text-xs">Tracked companies</Link>.</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function hash(s: string): string {
  // FNV-1a — a short stable key for a URL inside a Firestore map field (dots and slashes can't be field names).
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36) + s.length.toString(36);
}
function hostOf(url: string): string { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ""); } catch { return url; } }
function fmtDateTime(iso: string): string { const d = new Date(iso); return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Gauge, Inbox, Radar, RotateCw, X } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { useAuth } from "@/components/AuthProvider";
import { createDoc, mergeDoc, paths, useLiveCollection, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { Workbook } from "@/lib/pipeline/types";
import type { DiscoverResult } from "@/app/api/discover/route";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import { cancelScan, scanStatus, startScan, useExtensionBridge } from "@/lib/extension/bridge";
import { compactScan, discoverResultFromScan, scanSummary, type ScanEngine, type StoredScan } from "@/lib/extension/discoverMap";
import type { ScanProgress } from "@/lib/extension/contract";
import { trackedCompaniesText } from "@/lib/discover/starter";
import { makeScanFilter, scanFilterConfig } from "@/lib/discover/scanFilters";
import { SCORE_BATCH, SCORE_PER_SCAN, companyRoleKey, newRoles, type DiscoverCandidate, type ScanRole } from "@/lib/discover/candidates";
import { TRIAGE_PASS_MIN } from "@/lib/pipeline/stages";
import { jobBoardNames } from "@/lib/discover/jobBoards";

type Tab = "decide" | "inbox" | "unscored" | "boards";
/** A URL, or a bare host like careers.acme.com — the thing on a company line that isn't the name. */
const URL_RE = /^(https?:\/\/\S+|[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?)$/i;
interface Seen { dismissed?: Record<string, string> }

// career-ops' scan → pipeline funnel, as a page. The scan reads the tracked companies' careers feeds (zero tokens),
// filtered by title keywords and the scan filters, minus what the tracker or the scan history already has. Every
// new role then gets career-ops' first pass (fetched, liveness-checked, scored against the brief) and is routed by
// its score: 3.5 or more goes straight to the inbox, already scored; below stays here under "To decide" for the
// member to send on or dismiss (lib/discover/candidates.ts, /api/discover/score). The latest scan is kept
// (users/{uid}/discover/lastScan), so the page reopens on it; a kept scan's new roles wait under "Not scored yet".
export default function DiscoverView() {
  const p = usePipeline();
  const { user } = useAuth();
  const uid = user?.uid;
  const { data: workbook, loading: workbookLoading } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  const { data: seen } = useLiveDoc<Seen>(uid ? paths.discoverSeen(uid) : null);
  const { data: stored } = useLiveDoc<StoredScan>(uid ? paths.discoverLast(uid) : null);
  const [tab, setTab] = useState<Tab>("decide");
  // This visit's scan, when there is one; until then the kept scan is the page's result — whichever engine read the boards, here or in the extension.
  const [live, setResult] = useState<DiscoverResult | null>(null);
  const [touched, setTouched] = useState(false);
  const scanResult = live ?? (!touched && stored?.result ? stored.result : null);
  // Job boards are read on the server whichever engine reads the careers pages; with the extension, they arrive here.
  const [boardsLive, setBoardsLive] = useState<DiscoverResult | null>(null);
  const result = useMemo(() => mergeResults(scanResult, boardsLive), [scanResult, boardsLive]);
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
  // career-ops' job_boards (Compass › Job boards): the template's enabled boards until the member saves the section.
  const jobBoards = useMemo(() => workbookLoading ? [] : jobBoardNames(workbook).names, [workbook, workbookLoading]);
  const include = lines(workbook?.roles?.keywords);
  const exclude = lines(workbook?.roles?.exclude);

  const { data: candidates } = useLiveCollection<DiscoverCandidate>(uid, paths.discoverCandidates, "foundAt");
  const dismissed = useMemo(() => seen?.dismissed ?? {}, [seen]);
  // career-ops' location filter and posting-age limit (Compass › Scan filters), on whichever engine's result: what
  // fails them is counted, not shown — as scan.mjs counts its filtered_location / filtered_age rows. Then dedup as
  // scan.mjs does: the exact URL, then company+role, against the tracker and the scan history (the candidates).
  const filters = useMemo(() => scanFilterConfig(workbook), [workbook]);
  const rolesFrom = useCallback((result: DiscoverResult | null) => {
    const verdict = makeScanFilter(filters);
    const hidden = { location: 0, age: 0 };
    const roles: ScanRole[] = [];
    for (const b of result?.boards ?? []) {
      if (b.status !== "ok") continue;
      for (const j of b.jobs) {
        if (dismissed[hash(j.url)]) continue;
        const v = verdict(j);
        if (v !== "pass") { hidden[v]++; continue; }
        roles.push({ url: j.url, company: j.company || b.name, role: j.title, location: j.location, postedAt: j.postedAt, source: b.atsLabel ?? "a careers page" });
      }
    }
    const kept = candidates.filter((c) => c.status !== "error");
    const known = {
      urls: [...p.applications.map((a) => a.url ?? "").filter(Boolean), ...kept.map((c) => c.url)],
      companyRoles: [...p.applications, ...kept].map((a) => companyRoleKey(a.company ?? "", a.role ?? "")).filter((k): k is string => !!k),
    };
    const { fresh, duplicate } = newRoles(roles, known);
    fresh.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
    return { pending: fresh, hidden, duplicates: duplicate };
  }, [candidates, p.applications, dismissed, filters]);
  const { pending, hidden, duplicates } = useMemo(() => rolesFrom(result), [rolesFrom, result]);

  const decide = useMemo(() => candidates.filter((c) => c.status === "decide" || c.status === "error").sort((a, b) => (a.status === "error" ? 1 : 0) - (b.status === "error" ? 1 : 0) || (b.triage?.score ?? -1) - (a.triage?.score ?? -1)), [candidates]);
  const sent = useMemo(() => candidates.filter((c) => c.status === "inbox"), [candidates]);
  const closed = useMemo(() => candidates.filter((c) => c.status === "closed").length, [candidates]);

  // Scoring: career-ops' pipeline step on the new roles, a few per request, a capped number per scan.
  const [scoring, setScoring] = useState<{ done: number; total: number } | null>(null);
  const scoreRoles = useCallback(async (roles: ScanRole[]) => {
    if (!user || roles.length === 0) return;
    setScoring({ done: 0, total: roles.length }); setError(null);
    try {
      for (let i = 0; i < roles.length; i += SCORE_BATCH) {
        const token = await user.getIdToken();
        const res = await fetch("/api/discover/score", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ roles: roles.slice(i, i + SCORE_BATCH), today: p.today }) });
        if (!res.ok) throw new Error((await res.text()) || `Scoring answered ${res.status}.`);
        setScoring({ done: Math.min(i + SCORE_BATCH, roles.length), total: roles.length });
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Scoring didn't complete."); }
    finally { setScoring(null); }
  }, [user, p.today]);
  // A scan run on this visit is scored the moment it finishes (below, in each engine's completion); a kept scan — the
  // extension's daily one — waits for the button under "Not scored yet".
  const scoreScan = useCallback((r: DiscoverResult) => {
    const roles = rolesFrom(r).pending.slice(0, SCORE_PER_SCAN);
    if (roles.length) { setTab("decide"); void scoreRoles(roles); }
  }, [rolesFrom, scoreRoles]);

  // The server's read of the public ATS feeds — the fallback when the extension isn't installed in this browser.
  const scanOnServer = useCallback(async () => {
    if (!user || (boards.length === 0 && jobBoards.length === 0)) return;
    setScanning(true); setError(null); setEngine("server"); setBrowserScan(null); setTouched(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/discover", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ boards, jobBoards, include, exclude }) });
      if (!res.ok) throw new Error((await res.text()) || `The scan answered ${res.status}.`);
      const r = (await res.json()) as DiscoverResult;
      setResult(r);
      scoreScan(r);
      // Kept, so the page reopens on this scan. The extension keeps its own scans through /api/extension/scan.
      if (uid) void mergeDoc(paths.discoverLast(uid), compactScan(r, "server") as unknown as Record<string, unknown>).catch(() => { /* shown anyway */ });
    } catch (e) { setError(e instanceof Error ? e.message : "The scan didn't complete."); }
    finally { setScanning(false); }
  }, [user, uid, boards, jobBoards, include, exclude, scoreScan]);

  // With the extension: its browser reads the careers pages; the server reads the job boards at the same time. The
  // scan is scored once both are in (see the poll below), and only once.
  const boardsRead = useRef<Promise<DiscoverResult | null> | null>(null);
  const scored = useRef<string | null>(null);
  const scanInBrowser = useCallback(async () => {
    if (!ext || boards.length === 0) return;
    setError(null); setEngine("browser"); setResult(null); setBoardsLive(null); setTouched(true);
    boardsRead.current = jobBoards.length && user ? user.getIdToken().then((token) => fetch("/api/discover", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ boards: [], jobBoards, include, exclude }) }))
      .then(async (res) => { if (!res.ok) throw new Error((await res.text()) || `The job boards answered ${res.status}.`); const r = (await res.json()) as DiscoverResult; setBoardsLive(r); return r; })
      .catch((e) => { setError(e instanceof Error ? e.message : "The job boards didn't answer."); return null; }) : Promise.resolve(null);
    const r = await startScan({ boards: boards.map((b) => ({ name: b.name || hostOf(b.url), url: b.url })), include, exclude });
    if (!r.ok) { setError(r.error); setEngine(null); return; }
    setBrowserScan(r.value); setResult(discoverResultFromScan(r.value));
  }, [ext, user, boards, jobBoards, include, exclude]);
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
      const res = discoverResultFromScan(r.value);
      setBrowserScan(r.value); setResult(res);
      if (r.value.finishedAt && scored.current !== res.scannedAt) {
        scored.current = res.scannedAt;
        scoreScan(mergeResults(res, await (boardsRead.current ?? Promise.resolve(null))) ?? res);
      }
    }, 800);
    return () => clearInterval(t);
  }, [browserBusy, scoreScan]);
  const progress = browserBusy && browserScan ? scanSummary(browserScan) : null;

  /** A "to decide" candidate onto the tracker, carrying its first pass — no second fetch, no second model call. */
  async function sendToInbox(c: DiscoverCandidate) {
    if (!uid) return;
    setBusy(c.id);
    try {
      const ref = await createDoc(paths.applications(uid), { company: c.company, role: c.role, url: c.url, source: c.source || "scan", industry: "", score: null, state: "discovered", stateAt: p.today, discoveredAt: c.postedAt ?? p.today, appliedAt: null, discardReason: null, notes: c.location ? `Location: ${c.location}` : "", triage: c.triage ?? null, triageStatus: c.triage ? "done" : "pending", ...(c.jd ? { jd: c.jd } : {}), ...(c.liveness ? { liveness: c.liveness } : {}), updatedAt: Date.now() });
      await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: "discovered", at: p.today, source: "user", note: `Sent from Discover${c.triage ? ` — first pass ${c.triage.score ?? "?"}/5` : ""}` });
      await mergeDoc(paths.discoverCandidate(uid, c.id), { status: "inbox", applicationId: ref.id, updatedAt: Date.now() });
      // No first pass yet (it failed): run it on the row, as the inbox always has.
      if (!c.triage && user) void user.getIdToken().then((token) => fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [ref.id] }) })).catch(() => { /* shown as pending on the row */ });
    } finally { setBusy(null); }
  }
  async function dismissCandidate(c: DiscoverCandidate) {
    if (!uid) return;
    await mergeDoc(paths.discoverCandidate(uid, c.id), { status: "dismissed", updatedAt: Date.now() });
  }
  async function dismissRole(r: ScanRole) {
    if (!uid) return;
    await mergeDoc(paths.discoverSeen(uid), { dismissed: { [hash(r.url)]: p.today } });
  }
  const retry = (c: DiscoverCandidate) => scoreRoles([{ url: c.url, company: c.company, role: c.role, location: c.location, postedAt: c.postedAt, source: c.source }]);

  const tabs = [
    { key: "decide" as Tab, label: "To decide", badge: decide.length ? { n: decide.length, tone: "alert" as const } : undefined },
    { key: "inbox" as Tab, label: "Sent to inbox", badge: sent.length ? { n: sent.length } : undefined },
    ...(pending.length ? [{ key: "unscored" as Tab, label: "Not scored yet", badge: { n: pending.length } }] : []),
    { key: "boards" as Tab, label: "Boards", badge: boards.length ? { n: boards.length } : undefined },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="JobHacking" title="Discover" intro="Your tracked companies' careers pages, read when you ask and filtered by your title keywords. What you keep lands in the inbox; what you dismiss never comes back."
        actions={
          <button type="button" onClick={scan} disabled={inProgress || (boards.length === 0 && jobBoards.length === 0)} className="btn-primary btn-sm" title={ext && !ext.signedIn ? "Connect the extension first — click its icon" : undefined}><Radar className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {inProgress ? "Scanning…" : result ? "Scan again" : "Scan now"}</button>
        } />

      {tracked.starter && (
        <p className="text-sm text-jh-mute" role="note">Scanning the <span className="text-jh-ink">starter list</span>: {lines(tracked.text).length} companies from career-ops&rsquo; defaults, mostly AI and tech. Make it yours under <Link href="/compass/companies?section=tracked" className="link text-sm">Tracked companies</Link>: keep what fits, delete the rest, add your own.</p>
      )}
      {workbookLoading ? null : boards.length === 0 && jobBoards.length === 0 ? (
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

          {scoring && (
            <p className="text-sm text-jh-mute" role="status"><Gauge className="inline h-4 w-4 align-[-3px]" strokeWidth={1.5} aria-hidden /> First pass on the new roles — <Mono className="text-jh-ink">{scoring.done}</Mono> of <Mono>{scoring.total}</Mono> scored. {TRIAGE_PASS_MIN} or more goes straight to your inbox.</p>
          )}

          {tab === "decide" && (
            decide.length === 0 ? (
              <div className="card p-5"><EmptyState title={!result ? "Not scanned yet" : scoring ? "Scoring…" : "Nothing waiting on you"} body={!result ? (ext ? "Scan now opens each careers page in a hidden tab in this browser and reads it as you'd see it. New roles get career-ops' first pass: 3.5 or more goes to your inbox, the rest wait here for you." : "Scan now reads every board on Greenhouse, Ashby, Lever, Workable, SmartRecruiters or Workday. New roles get career-ops' first pass: 3.5 or more goes to your inbox, the rest wait here for you.") : `Roles scoring under ${TRIAGE_PASS_MIN} land here for you to send to the inbox or dismiss.${sent.length ? ` ${sent.length} went straight to your inbox.` : ""}${pending.length ? ` ${pending.length} new role${pending.length === 1 ? " isn't" : "s aren't"} scored yet.` : ""}${hidden.location + hidden.age > 0 ? ` Your scan filters hid ${hidden.location + hidden.age}.` : ""}${closed ? ` ${closed} posting${closed === 1 ? " was" : "s were"} already closed and dropped.` : ""}`} action={pending.length ? <button type="button" onClick={() => setTab("unscored")} className="btn-secondary btn-sm">Not scored yet</button> : hidden.location + hidden.age > 0 ? <Link href="/compass/companies?section=scan-filters" className="btn-secondary btn-sm">Scan filters</Link> : undefined} /></div>
            ) : (
              <section className="space-y-3" aria-label="To decide">
                <SectionHeading count={decide.length}>Under {TRIAGE_PASS_MIN} — your call</SectionHeading>
                <ol className="rows">
                  {decide.map((c) => (
                    <li key={c.id} className="row grid-cols-[minmax(0,1fr)_auto]">
                      <a href={c.url} target="_blank" rel="noopener noreferrer" className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                        <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{c.role}</span>
                        <span className="block truncate text-sm text-jh-mute">{[c.company, c.location, c.postedAt ? `posted ${fmtDate(c.postedAt)}` : ""].filter(Boolean).join(" · ")}</span>
                        <span className="block truncate text-sm">{c.status === "error" ? <span className="text-jh-red">First pass didn&rsquo;t complete: {c.error}</span> : <><Mono className="text-jh-ink">{c.triage?.score ?? "–"}/5</Mono> <span className="text-jh-mute">{c.triage?.verdict}{c.triage?.reason ? ` — ${c.triage.reason}` : ""}</span></>}</span>
                      </a>
                      <span className="flex items-center gap-1">
                        {c.status === "error" && <button type="button" onClick={() => retry(c)} disabled={!!scoring} className="icon-btn" aria-label={`Score ${c.role} again`} title="Run the first pass again"><RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>}
                        <button type="button" onClick={() => sendToInbox(c)} disabled={busy === c.id} className="btn-secondary btn-sm"><Inbox className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy === c.id ? "Adding…" : "Inbox"}</button>
                        <button type="button" onClick={() => dismissCandidate(c)} className="icon-btn" aria-label={`Dismiss ${c.role}`} title="Not for me — never show again"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )
          )}

          {tab === "inbox" && (
            sent.length === 0 ? (
              <div className="card p-5"><EmptyState title="Nothing sent yet" body={`Roles whose first pass scores ${TRIAGE_PASS_MIN} or more go straight to your inbox, already scored, and are listed here.`} /></div>
            ) : (
              <section className="space-y-3" aria-label="Sent to inbox">
                <SectionHeading count={sent.length}>Sent to your inbox</SectionHeading>
                <ol className="rows">
                  {sent.map((c) => (
                    <li key={c.id} className="row grid-cols-[minmax(0,1fr)_auto]">
                      <Link href={c.applicationId ? `/pipeline/tracker/${c.applicationId}` : "/pipeline/tracker"} className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                        <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{c.role}</span>
                        <span className="block truncate text-sm text-jh-mute">{[c.company, c.location, c.triage?.override === "priority" ? "priority company" : ""].filter(Boolean).join(" · ")}</span>
                        <span className="block truncate text-sm"><Mono className="text-jh-ink">{c.triage?.score ?? "–"}/5</Mono> <span className="text-jh-mute">{c.triage?.reason}</span></span>
                      </Link>
                      <a href={c.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Open the posting for ${c.role}`}><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a>
                    </li>
                  ))}
                </ol>
              </section>
            )
          )}

          {tab === "unscored" && (
            <section className="space-y-3" aria-label="Not scored yet">
              <SectionHeading count={pending.length} right={<button type="button" onClick={() => scoreRoles(pending.slice(0, SCORE_PER_SCAN))} disabled={!!scoring} className="btn-primary btn-sm"><Gauge className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Score {Math.min(pending.length, SCORE_PER_SCAN)}</button>}>New roles, not scored yet</SectionHeading>
              <ol className="rows">
                {pending.slice(0, 200).map((r) => (
                  <li key={r.url} className="row grid-cols-[minmax(0,1fr)_auto]">
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                      <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{r.role}</span>
                      <span className="block truncate text-sm text-jh-mute">{[r.company, r.location, r.postedAt ? `posted ${fmtDate(r.postedAt)}` : ""].filter(Boolean).join(" · ")}</span>
                    </a>
                    <span className="flex items-center gap-1">
                      <button type="button" onClick={() => scoreRoles([r])} disabled={!!scoring} className="btn-secondary btn-sm"><Gauge className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Score</button>
                      <button type="button" onClick={() => dismissRole(r)} className="icon-btn" aria-label={`Dismiss ${r.role}`} title="Not for me — never show again"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-xs text-jh-mute">{result ? `From the scan of ${fmtDateTime(result.scannedAt)}${engine === "browser" ? " in your browser" : ""}. ` : ""}A scan you run here is scored automatically, up to {SCORE_PER_SCAN} roles at a time{duplicates ? `; ${duplicates} already on your tracker or seen before were skipped` : ""}.</p>
            </section>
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
              {jobBoards.length > 0 && (<>
                <SectionHeading count={jobBoards.length}>Job boards</SectionHeading>
                <ol className="rows">
                  {jobBoards.map((n) => {
                    const r = result?.boards.find((x) => x.kind === "board" && x.name.toLowerCase() === n.toLowerCase());
                    return (
                      <li key={n} className="row grid-cols-[minmax(0,1fr)_auto]">
                        <span className="min-w-0">
                          <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{n}</span>
                          <span className="block truncate text-sm text-jh-mute">{!r ? (inProgress ? "scanning…" : "not scanned yet") : r.status === "ok" ? <>{r.atsLabel} · <Mono className="text-jh-ink">{r.total}</Mono> open · <Mono className="text-jh-ink">{r.matched}</Mono> match your titles</> : <span className="text-jh-red">{r.error}</span>}</span>
                        </span>
                        {r?.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Open ${n}`}><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a> : <span />}
                      </li>
                    );
                  })}
                </ol>
              </>)}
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
/** One scan's result with the job boards read beside it (the extension's scan doesn't read them). */
function mergeResults(a: DiscoverResult | null, b: DiscoverResult | null): DiscoverResult | null {
  if (!a || !b) return a ?? b;
  return { boards: [...a.boards.filter((x) => x.kind !== "board"), ...b.boards.filter((x) => x.kind === "board")], scannedAt: a.scannedAt };
}
function hostOf(url: string): string { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ""); } catch { return url; } }
function fmtDateTime(iso: string): string { const d = new Date(iso); return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }

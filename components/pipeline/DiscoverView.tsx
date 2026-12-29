"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Gauge, MapPin, X } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { toSearchArchetypes, type SearchProfile } from "@/lib/search/expand";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { Profile, Workbook } from "@/lib/pipeline/types";
import type { DiscoverResult } from "@/app/api/discover/route";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import { cancelScan, readPostings, scanStatus, startScan, useExtensionBridge } from "@/lib/extension/bridge";
import { READ_POSTINGS_SINCE, versionAtLeast } from "@/lib/extension/contract";
import { compactScan, discoverResultFromScan, scanSummary, type ScanEngine, type StoredScan } from "@/lib/extension/discoverMap";
import type { ScanProgress } from "@/lib/extension/contract";
import { hostOf, scanInputFor, seenKey } from "@/lib/discover/scanInput";
import { hiddenLine, hiddenTotal, makeScanFilter, noneHidden, scanFilterConfig } from "@/lib/discover/scanFilters";
import { DESCRIPTION_LABELS } from "@/lib/discover/descriptionFilters";
import { jobFields } from "@/lib/discover/boardJob";
import { SCORE_BATCH, SCORE_PER_SCAN, companyRoleKey, newRoles, type ScanRole } from "@/lib/discover/candidates";
import { TRIAGE_PASS_MIN } from "@/lib/pipeline/stages";
import { JOB_BOARDS_SECTION } from "@/lib/discover/jobBoards";
import { isSeekPostingUrl } from "@/lib/discover/seekSearches";
import { placeBoards, placesOf } from "@/lib/discover/localBoards";
import AiHunt from "./AiHunt";
import InboxView, { useInboxCandidates } from "./InboxView";
import { openAddJob } from "@/lib/shell/addJob";
import { SCAN_PARAM, flowCrumb } from "@/lib/flow/steps";
import { useText } from "@/components/text/TextProvider";
import { JOBS_TEXT } from "@/lib/text/jobs";

interface Seen { dismissed?: Record<string, string> }

// career-ops' Explore (web /explore, scan.mjs): the scan reads your portals — tracked companies' careers feeds and
// job boards — at zero tokens, filtered by title keywords and the scan filters, minus what the tracker or the scan
// history already has. Every new role then goes through career-ops' pipeline step (fetch, liveness, triage against
// the brief) and lands in the Pipeline inbox: 3.5 or more as a row, already triaged; below under "Needs review"
// (components/pipeline/InboxView.tsx, /api/discover/score). The latest scan is kept (users/{uid}/discover/lastScan),
// so the page reopens on it; a kept scan's new roles wait here as Unscored.
// The page is Triage (Find & Apply › Find jobs): Scan now and Add a job in the header, one scan line under it, the inbox as the
// body (Evaluate · Skip per row), and the scan's own detail folded below.
export default function DiscoverView() {
  const tx = useText(JOBS_TEXT);
  const p = usePipeline();
  const { user } = useAuth();
  const uid = user?.uid;
  const { data: workbook, loading: workbookLoading } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  const { data: seen } = useLiveDoc<Seen>(uid ? paths.discoverSeen(uid) : null);
  const { data: stored } = useLiveDoc<StoredScan>(uid ? paths.discoverLast(uid) : null);
  // Triage after a scan (Config): automatic (career-ops' CLI pipeline) or manual (career-ops' web — pick, then Triage).
  const { data: profile } = useLiveDoc<Profile>(uid ? paths.profile(uid) : null);
  const manual = profile?.triageMode === "manual";
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // This visit's scan, when there is one; until then the kept scan is the page's result — whichever engine read the boards, here or in the extension.
  const [live, setResult] = useState<DiscoverResult | null>(null);
  const [touched, setTouched] = useState(false);
  const scanResult = live ?? (!touched && stored?.result ? stored.result : null);
  // Job boards are read on the server whichever engine reads the careers pages; with the extension, they arrive here.
  const [boardsLive, setBoardsLive] = useState<DiscoverResult | null>(null);
  const result = useMemo(() => mergeResults(scanResult, boardsLive), [scanResult, boardsLive]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The browser extension, when it's installed here: a second engine that reads the boards in hidden tabs — the
  // member's own session renders them, so script-drawn lists and signed-in sites read like any other.
  const ext = useExtensionBridge();
  const [browserScan, setBrowserScan] = useState<ScanProgress | null>(null);
  const [liveEngine, setEngine] = useState<ScanEngine | null>(null);
  const engine = liveEngine ?? (!touched && stored?.result ? stored.engine : null);

  const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  // The member's tracked companies, or career-ops' starter list until they have saved that section (lib/discover/starter.ts).
  // Nothing until the workbook has loaded, so a member with their own list never sees the starter list flash by.
  // watchlist: a pre-Portals list, read until the Portals page folds it into Tracked companies.
  // What the scan reads (lib/discover/scanInput.ts — the same builder the scheduled scan uses). Nothing until the
  // workbook has loaded, so a member with their own list never sees the starter list flash by.
  // The archetypes as the AI read them (Targets › Target roles) — primary, secondary and adjacent: what titles match.
  const { data: searchProfile } = useLiveDoc<SearchProfile>(uid ? paths.searchProfile(uid) : null);
  const archetypes = useMemo(() => toSearchArchetypes(searchProfile), [searchProfile]);
  const input = useMemo(() => (workbookLoading ? null : scanInputFor(workbook, archetypes)), [workbook, workbookLoading, archetypes]);
  const tracked = input?.tracked ?? { text: "", starter: false };
  const boards = useMemo(() => input?.boards ?? [], [input]);
  const companiesWithoutUrl = input?.companiesWithoutUrl ?? 0;
  const jobBoards = useMemo(() => input?.jobBoards ?? [], [input]);
  // The extension can read SEEK ads for triage (read-postings) from this version on.
  const readsAds = !!ext && versionAtLeast(ext.version, READ_POSTINGS_SINCE);
  const include = useMemo(() => input?.include ?? [], [input]);
  const exclude = useMemo(() => input?.exclude ?? [], [input]);
  // The countries the scan judges country eligibility against — empty while that switch is off (Scan filters).
  const countries = useMemo(() => input?.countries ?? [], [input]);

  const { candidates, review: reviewList } = useInboxCandidates(uid);
  // AI hunt's dedup (upstream assembleDedupContext): the pipeline's postings, companies and roles, and the scan's candidates.
  const huntKnown = useMemo(() => ({ urls: [...p.applications.map((a) => a.url ?? ""), ...candidates.map((c) => c.url)].filter(Boolean), companies: [...p.applications.map((a) => a.company), ...candidates.map((c) => c.company)], roles: p.applications.map((a) => a.role) }), [p.applications, candidates]);
  const dismissed = useMemo(() => seen?.dismissed ?? {}, [seen]);
  // career-ops' location filter (Targets › Location) and posting-age limit (Portals › Posting age), on whichever engine's result: what
  // fails them is counted, not shown — as scan.mjs counts its filtered_location / filtered_age rows. Then dedup as
  // scan.mjs does: the exact URL, then company+role, against the tracker and the scan history (the candidates).
  const filters = useMemo(() => scanFilterConfig(workbook), [workbook]);
  const rolesFrom = useCallback((result: DiscoverResult | null) => {
    const verdict = makeScanFilter(filters);
    const hidden = noneHidden();
    const roles: ScanRole[] = [];
    for (const b of result?.boards ?? []) {
      if (b.status !== "ok") continue;
      for (const j of b.jobs) {
        if (dismissed[seenKey(j.url)]) continue;
        const v = verdict(j);
        if (v !== "pass") { hidden[v]++; continue; }
        roles.push({ url: j.url, company: j.company || b.name, role: j.title, location: j.location, postedAt: j.postedAt, source: b.atsLabel ?? "a careers page", ...(j.restricted ? { restricted: j.restricted } : {}), ...jobFields(j) });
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

  // Location help (lib/discover/localBoards.ts): the filter only hides what the sources return, so when it hides most
  // of a scan — or there's no location and the scan reads US-heavy sources — say so, and offer sources that cover the
  // member's places: local job boards, and an AI hunt aimed there.
  const places = useMemo(() => placesOf(filters), [filters]);
  const localBoards = useMemo(() => placeBoards(places, jobBoards), [places, jobBoards]);
  const [huntSeed, setHuntSeed] = useState<{ text: string; n: number } | null>(null);
  const [addingBoards, setAddingBoards] = useState(false);
  const [boardsAdded, setBoardsAdded] = useState<string[]>([]);
  const readable = pending.length + duplicates;
  const mostlyElsewhere = !!result && places.length > 0 && hidden.location > 0 && hidden.location >= 2 * readable;
  const noPlace = !!result && places.length === 0;
  async function addLocalBoards() {
    if (!uid || !localBoards.length) return;
    setAddingBoards(true); setError(null);
    try {
      await mergeDoc(paths.workbook(uid), { [JOB_BOARDS_SECTION]: { boards: [...jobBoards, ...localBoards].join("\n") } });
      setBoardsAdded(localBoards);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not add those job boards."); }
    finally { setAddingBoards(false); }
  }
  const huntHere = () => setHuntSeed((s) => ({ text: [archetypes.filter((a) => a.fit === "primary").map((a) => a.name).slice(0, 3).join(" or ") || include.slice(0, 3).join(" or ") || "Roles that fit my profile", places.length ? `in ${places.join(", ")}` : ""].filter(Boolean).join(" "), n: (s?.n ?? 0) + 1 }));

  // Roles a description filter hid after reading the ad (stored dismissed, so they're never read twice).
  const byDescription = useMemo(() => {
    const n: Partial<Record<keyof typeof DESCRIPTION_LABELS, number>> = {};
    for (const c of candidates) if (c.filtered) n[c.filtered] = (n[c.filtered] ?? 0) + 1;
    return (Object.keys(DESCRIPTION_LABELS) as (keyof typeof DESCRIPTION_LABELS)[]).filter((k) => n[k]).map((k) => `${n[k]} ${DESCRIPTION_LABELS[k]}`).join(", ");
  }, [candidates]);

  // Scoring: career-ops' pipeline step on the new roles, a few per request, a capped number per scan.
  const [scoring, setScoring] = useState<{ done: number; total: number } | null>(null);
  const scoreRoles = useCallback(async (roles: ScanRole[]) => {
    if (!user || roles.length === 0) return;
    setScoring({ done: 0, total: roles.length }); setError(null);
    try {
      for (let i = 0; i < roles.length; i += SCORE_BATCH) {
        let batch = roles.slice(i, i + SCORE_BATCH);
        // SEEK ads can't be fetched by our server: the extension reads them first and the text rides along as `jd`.
        // Without it (or on a read that fails) the role still goes, and triage marks it as unreadable.
        const ads = readsAds ? batch.filter((r) => !r.jd && isSeekPostingUrl(r.url)).map((r) => r.url) : [];
        if (ads.length) {
          const read = await readPostings(ads);
          const text = new Map(read.ok ? read.value.filter((x) => x.ok).map((x) => [x.url, (x as { text: string }).text] as const) : []);
          batch = batch.map((r) => (text.has(r.url) ? { ...r, jd: text.get(r.url) } : r));
        }
        const token = await user.getIdToken();
        const res = await fetch("/api/discover/score", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ roles: batch, today: p.today }) });
        if (!res.ok) throw new Error((await res.text()) || `Scoring answered ${res.status}.`);
        setScoring({ done: Math.min(i + SCORE_BATCH, roles.length), total: roles.length });
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Scoring didn't complete."); }
    finally { setScoring(null); }
  }, [user, p.today, readsAds]);
  // A scan run on this visit is scored the moment it finishes (below, in each engine's completion); a kept scan — the
  // extension's daily one — waits for the button under Unscored.
  const scoreScan = useCallback((r: DiscoverResult) => {
    const roles = rolesFrom(r).pending.slice(0, SCORE_PER_SCAN);
    if (!roles.length) return;
    if (!manual) void scoreRoles(roles);
  }, [rolesFrom, scoreRoles, manual]);

  // The server's read of the public ATS feeds — the fallback when the extension isn't installed in this browser.
  const scanOnServer = useCallback(async () => {
    if (!user || (boards.length === 0 && jobBoards.length === 0)) return;
    setScanning(true); setError(null); setEngine("server"); setBrowserScan(null); setTouched(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/discover", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ boards, jobBoards, countries }) });
      if (!res.ok) throw new Error((await res.text()) || `The scan answered ${res.status}.`);
      const r = (await res.json()) as DiscoverResult;
      setResult(r);
      scoreScan(r);
      // Kept, so the page reopens on this scan. The extension keeps its own scans through /api/extension/scan.
      if (uid) void mergeDoc(paths.discoverLast(uid), compactScan(r, "server") as unknown as Record<string, unknown>).catch(() => { /* shown anyway */ });
    } catch (e) { setError(e instanceof Error ? e.message : "The scan didn't complete."); }
    finally { setScanning(false); }
  }, [user, uid, boards, jobBoards, countries, scoreScan]);

  // With the extension: its browser reads the careers pages; the server reads the job boards at the same time. The
  // scan is scored once both are in (see the poll below), and only once.
  const boardsRead = useRef<Promise<DiscoverResult | null> | null>(null);
  const scored = useRef<string | null>(null);
  const scanInBrowser = useCallback(async () => {
    if (!ext || boards.length === 0) return;
    setError(null); setEngine("browser"); setResult(null); setBoardsLive(null); setTouched(true);
    boardsRead.current = jobBoards.length && user ? user.getIdToken().then((token) => fetch("/api/discover", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ boards: [], jobBoards, countries }) }))
      .then(async (res) => { if (!res.ok) throw new Error((await res.text()) || `The job boards answered ${res.status}.`); const r = (await res.json()) as DiscoverResult; setBoardsLive(r); return r; })
      .catch((e) => { setError(e instanceof Error ? e.message : "The job boards didn't answer."); return null; }) : Promise.resolve(null);
    const r = await startScan({ boards: boards.map((b) => ({ name: b.name || hostOf(b.url), url: b.url })), include, exclude, archetypes });
    if (!r.ok) { setError(r.error); setEngine(null); return; }
    setBrowserScan(r.value); setResult(discoverResultFromScan(r.value));
  }, [ext, user, boards, jobBoards, include, exclude, archetypes, countries]);
  // One scan, one button: the extension reads the boards when it's here (it sees everything the server sees, and
  // script-drawn and signed-in pages besides); without it, the server reads the public feeds.
  // With no careers pages to read, there is nothing for the browser: the server reads the job boards.
  const scan = ext && boards.length > 0 ? scanInBrowser : scanOnServer;
  // While the extension scans, follow along: its progress becomes the result the tabs below already know how to show.
  const browserBusy = engine === "browser" && !!browserScan && !browserScan.finishedAt;
  const inProgress = scanning || browserBusy;
  // Arriving from Evaluate's "Scan now" (?scan=1): press this page's own Scan once. It waits two seconds first, so the
  // extension has answered (it pings at 1.5 s) and the scan picks the same engine the button would.
  const [autoScan, setAutoScan] = useState(false);
  const autoRan = useRef(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get(SCAN_PARAM) !== "1") return;
    const t = setTimeout(() => setAutoScan(true), 2_000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!autoScan || autoRan.current || workbookLoading || !user) return;
    autoRan.current = true;
    // Dropped from the URL, so a reload doesn't scan again.
    window.history.replaceState(null, "", window.location.pathname);
    if (!inProgress && (boards.length > 0 || jobBoards.length > 0)) void scan();
  }, [autoScan, workbookLoading, user, inProgress, boards, jobBoards, scan]);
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

  async function dismissRole(r: ScanRole) {
    if (!uid) return;
    await mergeDoc(paths.discoverSeen(uid), { dismissed: { [seenKey(r.url)]: p.today } });
  }

  // Zone 3, the alert slot: one notice at a time, most urgent first.
  const notice = error ? <p role="alert" className="text-sm text-jh-red">{error}</p>
    : engine === "browser" && browserScan?.finishedAt && browserScan.needsPermission.length > 0 ? (
      <p className="text-sm text-jh-body" role="status"><Mono className="text-jh-ink">{browserScan.needsPermission.length}</Mono> site{browserScan.needsPermission.length === 1 ? " wasn't" : "s weren't"}{" "}{tx("jobs.triage.read-the-extension-needs-your-ok")}{" "}<span className="text-jh-ink">{tx("jobs.triage.my-portals")}</span> → <span className="text-jh-ink">{tx("jobs.triage.allow")}</span>{tx("jobs.triage.then-scan-again")}</p>
    ) : boardsAdded.length > 0 ? (
      <p className="text-sm text-jh-body" role="status">{tx("jobs.triage.added-to-your", { list: boardsAdded.join(" · ") })}{" "}<Link href="/profile/target-companies?section=job-boards" className="link text-sm">{tx("jobs.triage.job-boards")}</Link>{tx("jobs.triage.scan-again-to-read-them")}</p>
    ) : (mostlyElsewhere || noPlace) && !inProgress ? (
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-jh-body" aria-label="Location">
        <MapPin className="h-4 w-4 shrink-0 self-center text-jh-mute" strokeWidth={1.5} aria-hidden />
        <span>{mostlyElsewhere ? <><Mono className="text-jh-ink">{hidden.location}</Mono> of <Mono>{hidden.location + readable}</Mono>{" "}{tx("jobs.triage.roles-were-outside", { list: places.join(" · ") })}</> : tx("jobs.triage.no-location-set-so-youre-seeing")}</span>
        {noPlace && <Link href="/profile/targets?section=location" className="link text-sm">{tx("jobs.triage.set-your-location")}</Link>}
        {mostlyElsewhere && localBoards.length > 0 && <button type="button" onClick={() => void addLocalBoards()} disabled={addingBoards || !uid} className="link text-sm" title={localBoards.join(", ")}>{addingBoards ? tx("jobs.triage.adding") : `Add ${localBoards.length} local job board${localBoards.length === 1 ? "" : "s"}`}</button>}
        {mostlyElsewhere && <button type="button" onClick={huntHere} className="link text-sm">{tx("jobs.triage.hunt-in", { places: places[0] })}{places.length > 1 ? ` +${places.length - 1}` : ""}</button>}
      </p>
    ) : null;
  const nothingToScan = boards.length === 0 && jobBoards.length === 0;
  const selected = pending.filter((r) => picked.has(r.url));
  const toScore = selected.length ? selected : pending;

  const hunt = () => setHuntSeed((s) => ({ text: "", n: (s?.n ?? 0) + 1 }));
  return (
    <div className="max-w-[960px] space-y-6">
      {/* Zone 1 — one primary action (Scan), one secondary (Add a job); the scan's state on one line under them. */}
      <div className="space-y-3">
        <PageHeader eyebrow={flowCrumb("triage")} title={tx("jobs.triage.triage")} intro={tx("jobs.triage.new-roles-with-a-quick-score")}
          actions={<>
            <button type="button" onClick={openAddJob} aria-haspopup="dialog" className="fl-btn">{tx("jobs.triage.add-a-job")}</button>
            <button type="button" onClick={scan} disabled={inProgress || nothingToScan} className="fl-btn-primary" title={ext && !ext.signedIn ? tx("jobs.triage.connect-the-extension-first-click-its") : undefined}>{inProgress ? tx("jobs.triage.scanning") : result ? tx("jobs.triage.scan-again") : tx("jobs.triage.scan-now")}</button>
          </>} />
        <p className="!mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-jh-mute" role="status">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${inProgress || scoring ? "animate-pulse bg-jh-warn-dot" : result ? "bg-rb-green-dark" : "bg-jh-mute-2"}`} aria-hidden />
          {progress ? (<>
            <span>{tx("jobs.triage.reading-in-your-browser")}{" "}<Mono className="text-jh-ink">{progress.done}</Mono> of <Mono>{progress.total}</Mono> boards{progress.reading.length ? <>{" "}{tx("jobs.triage.now", { list: progress.reading.slice(0, 2).join(", ") })}</> : null}</span>
            <button type="button" onClick={() => cancelScan()} className="fl-link p-0">{tx("jobs.triage.stop")}</button>
          </>) : scanning ? <span>{tx("jobs.triage.scanning-your-portals")}</span>
          : scoring ? <span>{tx("jobs.triage.quick-score")}{" "}<Mono className="text-jh-ink">{scoring.done}</Mono> of <Mono>{scoring.total}</Mono></span>
          : <span>{workbookLoading ? "" : nothingToScan ? tx("jobs.triage.nothing-to-scan-yet") : result ? `Last scan ${fmtDateTime(result.scannedAt)}${engine === "browser" ? " in your browser" : ""} · ${boards.length} compan${boards.length === 1 ? "y" : "ies"}, ${jobBoards.length} job board${jobBoards.length === 1 ? "" : "s"}` : tx("jobs.triage.not-scanned-yet")}</span>}
          <span aria-hidden>·</span>
          <Link href="/profile/target-companies?section=schedule" className="fl-link p-0">{tx("jobs.triage.companies-schedule")}</Link>
          <span aria-hidden>·</span>
          <button type="button" onClick={hunt} className="fl-link p-0">{tx("jobs.triage.hunt-with-ai")}</button>
        </p>
        {notice}
        <AiHunt user={user ?? null} workbook={workbook ?? null} today={p.today} known={huntKnown} places={places} seed={huntSeed} />
      </div>

      {!workbookLoading && nothingToScan && (
        <div className="card p-6"><EmptyState title={tx("jobs.triage.nothing-to-scan-yet")} body={tx("jobs.triage.add-your-tracked-companies-with-their")} action={<><Link href="/profile/target-companies?section=tracked" className="btn-secondary btn-sm">{tx("jobs.triage.tracked-companies")}</Link><Link href="/profile/targets?section=roles" className="btn-secondary btn-sm">{tx("jobs.triage.target-roles")}</Link></>} /></div>
      )}

      {/* The scan's roles not yet quick-scored (a kept scan, or manual scoring) — only while there are some. */}
      {pending.length > 0 && (
        <section className="space-y-3" aria-label="New roles">
          <SectionHeading count={pending.length} right={<button type="button" onClick={() => { void scoreRoles(toScore.slice(0, SCORE_PER_SCAN)); setPicked(new Set()); }} disabled={!!scoring} className="btn-secondary btn-sm"><Gauge className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("jobs.triage.quick-score-2")}{" "}{selected.length ? tx("jobs.triage.selected", { number: String(Math.min(selected.length, SCORE_PER_SCAN)) }) : Math.min(pending.length, SCORE_PER_SCAN)}</button>}>{tx("jobs.triage.new-roles-not-yet-scored")}</SectionHeading>
          {manual && <p className="text-sm text-jh-mute">Tick the roles worth a look, then Quick score — only those spend.</p>}
          <ol className="rows">
            {pending.slice(0, 200).map((r) => (
              <li key={r.url} className={`group row ${manual ? "grid-cols-[1.75rem_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]"}`}>
                {manual && <input type="checkbox" checked={picked.has(r.url)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(r.url)) n.delete(r.url); else n.add(r.url); return n; })} aria-label={`Select ${r.company}, ${r.role}`} />}
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                  <span className="block truncate font-display text-ui font-semibold text-jh-ink">{r.role}</span>
                  <span className="block truncate text-sm text-jh-mute">{[r.company, r.location, r.postedAt ? `posted ${fmtDate(r.postedAt)}` : ""].filter(Boolean).join(" · ")}</span>
                </a>
                <span className="flex items-center gap-1 transition-opacity duration-150 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                  <button type="button" onClick={() => scoreRoles([r])} disabled={!!scoring} className="btn-secondary btn-sm"><Gauge className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("jobs.triage.quick-score-2")}</button>
                  <button type="button" onClick={() => dismissRole(r)} className="icon-btn" aria-label={`Skip ${r.company} ${r.role}`} title={tx("jobs.triage.skip-never-show-again")}><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Zone 4 — the inbox: what passed the quick score, and Needs review. */}
      <div>
        <InboxView p={p} review={reviewList} onExplore />
        <p className="fl-foot">{tx("jobs.triage.skip-here-skip-on-the-quick")}</p>
      </div>

      {/* Footer — every explanation and the per-source detail, one click away. */}
      {!workbookLoading && !nothingToScan && (
        <details className="group border-t border-jh-line pt-4 text-sm text-jh-mute" aria-label="Scan details">
          <summary className="cursor-pointer list-none text-jh-ink underline-offset-2 hover:underline">{tx("jobs.triage.scan-details")}{hiddenTotal(hidden) > 0 || duplicates ? <span className="text-jh-mute"> · {[hiddenTotal(hidden) > 0 ? `${hiddenTotal(hidden)} hidden by filters` : "", duplicates ? `${duplicates} already seen` : ""].filter(Boolean).join(" · ")}</span> : null}</summary>
          <div className="mt-4 max-w-prose space-y-3 leading-relaxed">
            <p>We read the careers pages of the companies you follow (Greenhouse, Ashby, Lever, Workable, SmartRecruiters, Workday) and your job boards. It&rsquo;s free: no tokens are spent. With the browser extension installed, it scans in hidden tabs. What you keep lands in the inbox above; what you skip never comes back.</p>
            <p>
              <Mono className="text-jh-ink">{boards.length}</Mono> careers page{boards.length === 1 ? "" : "s"}{companiesWithoutUrl > 0 && <> · <Mono>{companiesWithoutUrl}</Mono> tracked compan{companiesWithoutUrl === 1 ? "y" : "ies"}{" "}{tx("jobs.triage.without-a-url-not-scanned")}</>}
              {archetypes.length > 0 ? <>{" "}{tx("jobs.triage.titles-from-your")}{" "}<Link href="/profile/targets?section=roles" className="link text-sm">{tx("jobs.triage.archetypes")}</Link>: <span className="text-jh-ink">{archetypes.map((a) => a.name).join(" · ")}</span></> : include.length > 0 ? <>{" "}{tx("jobs.triage.titles-matching-your")}{" "}<Link href="/profile/targets?section=roles" className="link text-sm">{tx("jobs.triage.primary-role")}</Link>: <span className="text-jh-ink">{include.join(" · ")}</span></> : <> · <Link href="/profile/targets?section=roles" className="link text-sm">{tx("jobs.triage.no-target-roles-yet")}</Link>{" "}{tx("jobs.triage.every-title-counts")}</>}
              {" · "}<Link href="/profile/targets?section=location" className="link text-sm">{filters.location_filter?.allow?.length ? tx("jobs.triage.roles-in", { list: filters.location_filter.allow.join(" · ") }) : tx("jobs.triage.roles-from-anywhere")}</Link>{", "}<Link href="/profile/target-companies?section=scan-filters" className="link text-sm">{filters.max_posting_age_days > 0 ? tx("jobs.triage.posted-in-the-last-days", { days: String(filters.max_posting_age_days) }) : tx("jobs.triage.any-posting-age")}</Link>
              {hiddenTotal(hidden) > 0 && <>{" "}{tx("jobs.triage.hidden", { list: hiddenLine(hidden) })}</>}
              {byDescription && <>{" "}{tx("jobs.triage.description-filters-hid", { number: byDescription })}</>}
            </p>
            {tracked.starter && (
              <p role="note">{tx("jobs.triage.scanning-the")}{" "}<span className="text-jh-ink">{tx("jobs.triage.starter-list")}</span>{tx("jobs.triage.companies-picked-by-jobhackers-mostly-ai", { count: String(lines(tracked.text).length) })}{" "}<Link href="/profile/target-companies?section=tracked" className="link text-sm">{tx("jobs.triage.tracked-companies")}</Link>{tx("jobs.triage.keep-what-fits-delete-the-rest")}</p>
            )}
            <p><span className="text-jh-ink">{tx("jobs.triage.quick-score-2")}</span>{" "}{tx("jobs.triage.is-a-fast-first-read-of", { score: String(TRIAGE_PASS_MIN) })}{" "}{manual ? <>{tx("jobs.triage.its-manual")}<Link href="/profile/target-companies?section=schedule" className="link text-sm">{tx("jobs.triage.schedule")}</Link>{tx("jobs.triage.nothing-is-scored-until-you-press")}</> : tx("jobs.triage.a-scan-you-run-here-is", { limit: String(SCORE_PER_SCAN) })}{duplicates ? ` ${duplicates} role${duplicates === 1 ? "" : "s"} already on your tracker or seen before ${duplicates === 1 ? "was" : "were"} skipped.` : ""}</p>
          </div>
          <div className="mt-6 space-y-3">
            <SectionHeading count={boards.length}>{tx("jobs.triage.tracked-companies")}</SectionHeading>
            <ol className="rows">
              {boards.map((b) => {
                const r = result?.boards.find((x) => x.url === b.url);
                return (
                  <li key={b.url} className="row grid-cols-[minmax(0,1fr)_auto]">
                    <span className="min-w-0">
                      <span className="block truncate font-display text-ui font-semibold text-jh-ink">{b.name || hostOf(b.url)}</span>
                      <span className="block truncate text-sm text-jh-mute">
                        {!r ? (inProgress ? tx("jobs.triage.scanning-2") : tx("jobs.triage.not-scanned-yet-2")) : r.status === "unsupported" ? `Can't read it — ${r.error ?? "not a feed we can read"}. Open it by hand, or paste the ATS board's own URL.` : r.status === "error" ? <span className="text-jh-red">{r.atsLabel ? `${r.atsLabel}: ` : ""}{r.error}</span> : <>{r.atsLabel}{r.note ? ` (${r.note})` : ""} · <Mono className="text-jh-ink">{r.total}</Mono> open · <Mono className="text-jh-ink">{r.matched}</Mono>{" "}{tx("jobs.triage.match-your-titles")}</>}
                      </span>
                    </span>
                    <a href={b.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Open ${b.name || b.url}`}><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a>
                  </li>
                );
              })}
            </ol>
            {jobBoards.length > 0 && (<>
              <SectionHeading count={jobBoards.length}>{tx("jobs.triage.job-boards-2")}</SectionHeading>
              <ol className="rows">
                {jobBoards.map((n) => {
                  const r = result?.boards.find((x) => x.kind === "board" && x.name.toLowerCase() === n.toLowerCase());
                  return (
                    <li key={n} className="row grid-cols-[minmax(0,1fr)_auto]">
                      <span className="min-w-0">
                        <span className="block truncate font-display text-ui font-semibold text-jh-ink">{n}</span>
                        <span className="block truncate text-sm text-jh-mute">{!r ? (inProgress ? tx("jobs.triage.scanning-2") : tx("jobs.triage.not-scanned-yet-2")) : r.status === "ok" ? <>{r.atsLabel} · <Mono className="text-jh-ink">{r.total}</Mono> open · <Mono className="text-jh-ink">{r.matched}</Mono>{" "}{tx("jobs.triage.match-your-titles")}</> : <span className="text-jh-red">{r.error}</span>}</span>
                      </span>
                      {r?.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Open ${n}`}><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a> : <span />}
                    </li>
                  );
                })}
              </ol>
            </>)}
            <p className="max-w-prose text-xs">{tx("jobs.triage.readable-feeds-greenhouse-ashby-lever-workable")}{" "}<Link href="/profile/target-companies?section=tracked" className="link text-xs">{tx("jobs.triage.tracked-companies")}</Link>.</p>
          </div>
        </details>
      )}
    </div>
  );
}

/** One scan's result with the job boards read beside it (the extension's scan doesn't read them). */
function mergeResults(a: DiscoverResult | null, b: DiscoverResult | null): DiscoverResult | null {
  if (!a || !b) return a ?? b;
  return { boards: [...a.boards.filter((x) => x.kind !== "board"), ...b.boards.filter((x) => x.kind === "board")], scannedAt: a.scannedAt };
}
function fmtDateTime(iso: string): string { const d = new Date(iso); return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }

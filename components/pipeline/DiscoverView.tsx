"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Gauge, Inbox, MapPin, Radar, Sparkles, X } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveCollection, useLiveDoc } from "@/lib/firestore/db";
import type { SearchProfile } from "@/lib/search/expand";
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
import { makeTitleWidener } from "@/lib/discover/titleOverrides";
import { jobFields } from "@/lib/discover/boardJob";
import { SCORE_BATCH, SCORE_PER_SCAN, companyRoleKey, newRoles, type DiscoverCandidate, type ScanRole } from "@/lib/discover/candidates";
import { TRIAGE_PASS_MIN } from "@/lib/pipeline/stages";
import { JOB_BOARDS_SECTION } from "@/lib/discover/jobBoards";
import { isSeekPostingUrl, seekSearchName, seekSearchUrl } from "@/lib/discover/seekSearches";
import { placeBoards, placesOf } from "@/lib/discover/localBoards";
import AiHunt from "./AiHunt";

type Tab = "unscored" | "boards";
interface Seen { dismissed?: Record<string, string> }

// career-ops' Explore (web /explore, scan.mjs): the scan reads your portals — tracked companies' careers feeds and
// job boards — at zero tokens, filtered by title keywords and the scan filters, minus what the tracker or the scan
// history already has. Every new role then goes through career-ops' pipeline step (fetch, liveness, triage against
// the brief) and lands in the Pipeline inbox: 3.5 or more as a row, already triaged; below under "Needs review"
// (components/pipeline/InboxView.tsx, /api/discover/score). The latest scan is kept (users/{uid}/discover/lastScan),
// so the page reopens on it; a kept scan's new roles wait here as Unscored.
export default function DiscoverView() {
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
  const [tab, setTab] = useState<Tab>("unscored");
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
  // The main-target archetype names, as the AI read them — SEEK's keywords fall back on them when there's no title filter.
  const { data: searchProfile } = useLiveDoc<SearchProfile>(uid ? paths.searchProfile(uid) : null);
  const primaryArchetypes = useMemo(() => (searchProfile?.archetypes ?? []).filter((a) => a.fit === "primary").map((a) => a.name), [searchProfile]);
  const input = useMemo(() => (workbookLoading ? null : scanInputFor(workbook, primaryArchetypes)), [workbook, workbookLoading, primaryArchetypes]);
  const tracked = input?.tracked ?? { text: "", starter: false };
  const boards = useMemo(() => input?.boards ?? [], [input]);
  const companiesWithoutUrl = input?.companiesWithoutUrl ?? 0;
  const jobBoards = useMemo(() => input?.jobBoards ?? [], [input]);
  // Portals › SEEK searches (career-ops' seek_searches): SEEK challenges our servers, so only the extension reads them —
  // each search is one more board for its scan (lib/discover/seekSearches.ts).
  const seek = useMemo(() => input?.seek ?? null, [input]);
  const seekBoards = useMemo(() => (seek ? seek.searches.map((s) => ({ name: seekSearchName(s), url: seekSearchUrl(s) })) : []), [seek]);
  // The extension can read SEEK ads for triage (read-postings) from this version on.
  const readsAds = !!ext && versionAtLeast(ext.version, READ_POSTINGS_SINCE);
  const include = useMemo(() => input?.include ?? [], [input]);
  const exclude = useMemo(() => input?.exclude ?? [], [input]);
  // Portals › Title filter overrides: extra title keywords for named companies (lib/discover/titleOverrides.ts).
  const titleOverrides = useMemo(() => input?.titleOverrides ?? [], [input]);
  const widen = useMemo(() => makeTitleWidener(titleOverrides, exclude), [titleOverrides, exclude]);
  // The countries the scan judges country eligibility against — empty while that switch is off (Scan filters).
  const countries = useMemo(() => input?.countries ?? [], [input]);

  const { data: candidates } = useLiveCollection<DiscoverCandidate>(uid, paths.discoverCandidates, "foundAt");
  // AI hunt's dedup (upstream assembleDedupContext): the pipeline's postings, companies and roles, and the scan's candidates.
  const huntKnown = useMemo(() => ({ urls: [...p.applications.map((a) => a.url ?? ""), ...candidates.map((c) => c.url)].filter(Boolean), companies: [...p.applications.map((a) => a.company), ...candidates.map((c) => c.company)], roles: p.applications.map((a) => a.role) }), [p.applications, candidates]);
  const dismissed = useMemo(() => seen?.dismissed ?? {}, [seen]);
  // career-ops' location filter and posting-age limit (Portals › Location filter), on whichever engine's result: what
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
  const huntHere = () => setHuntSeed((s) => ({ text: [include.slice(0, 3).join(" or ") || "Roles that fit my profile", places.length ? `in ${places.join(", ")}` : ""].filter(Boolean).join(" "), n: (s?.n ?? 0) + 1 }));

  const review = useMemo(() => candidates.filter((c) => c.status === "decide" || c.status === "error").length, [candidates]);
  const sent = useMemo(() => candidates.filter((c) => c.status === "inbox").length, [candidates]);
  const closed = useMemo(() => candidates.filter((c) => c.status === "closed").length, [candidates]);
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
    setTab("unscored");
    if (!manual) void scoreRoles(roles);
  }, [rolesFrom, scoreRoles, manual]);

  // The server's read of the public ATS feeds — the fallback when the extension isn't installed in this browser.
  const scanOnServer = useCallback(async () => {
    if (!user || (boards.length === 0 && jobBoards.length === 0)) return;
    setScanning(true); setError(null); setEngine("server"); setBrowserScan(null); setTouched(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/discover", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ boards, jobBoards, include, exclude, countries, titleOverrides }) });
      if (!res.ok) throw new Error((await res.text()) || `The scan answered ${res.status}.`);
      const r = (await res.json()) as DiscoverResult;
      setResult(r);
      scoreScan(r);
      // Kept, so the page reopens on this scan. The extension keeps its own scans through /api/extension/scan.
      if (uid) void mergeDoc(paths.discoverLast(uid), compactScan(r, "server") as unknown as Record<string, unknown>).catch(() => { /* shown anyway */ });
    } catch (e) { setError(e instanceof Error ? e.message : "The scan didn't complete."); }
    finally { setScanning(false); }
  }, [user, uid, boards, jobBoards, include, exclude, countries, titleOverrides, scoreScan]);

  // With the extension: its browser reads the careers pages; the server reads the job boards at the same time. The
  // scan is scored once both are in (see the poll below), and only once.
  const boardsRead = useRef<Promise<DiscoverResult | null> | null>(null);
  const scored = useRef<string | null>(null);
  const scanInBrowser = useCallback(async () => {
    if (!ext || (boards.length === 0 && seekBoards.length === 0)) return;
    setError(null); setEngine("browser"); setResult(null); setBoardsLive(null); setTouched(true);
    boardsRead.current = jobBoards.length && user ? user.getIdToken().then((token) => fetch("/api/discover", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ boards: [], jobBoards, include, exclude, countries, titleOverrides }) }))
      .then(async (res) => { if (!res.ok) throw new Error((await res.text()) || `The job boards answered ${res.status}.`); const r = (await res.json()) as DiscoverResult; setBoardsLive(r); return r; })
      .catch((e) => { setError(e instanceof Error ? e.message : "The job boards didn't answer."); return null; }) : Promise.resolve(null);
    const r = await startScan({ boards: [...boards.map((b) => ({ name: b.name || hostOf(b.url), url: b.url })), ...seekBoards], include, exclude });
    if (!r.ok) { setError(r.error); setEngine(null); return; }
    setBrowserScan(r.value); setResult(discoverResultFromScan(r.value, widen));
  }, [ext, user, boards, jobBoards, include, exclude, countries, titleOverrides, widen, seekBoards]);
  // One scan, one button: the extension reads the boards when it's here (it sees everything the server sees, and
  // script-drawn and signed-in pages besides); without it, the server reads the public feeds.
  // With no careers pages or SEEK searches to read, there is nothing for the browser: the server reads the job boards.
  const scan = ext && (boards.length > 0 || seekBoards.length > 0) ? scanInBrowser : scanOnServer;
  // While the extension scans, follow along: its progress becomes the result the tabs below already know how to show.
  const browserBusy = engine === "browser" && !!browserScan && !browserScan.finishedAt;
  const inProgress = scanning || browserBusy;
  useEffect(() => {
    if (!browserBusy) return;
    const t = setInterval(async () => {
      const r = await scanStatus();
      if (!r.ok || !r.value) return;
      const res = discoverResultFromScan(r.value, widen);
      setBrowserScan(r.value); setResult(res);
      if (r.value.finishedAt && scored.current !== res.scannedAt) {
        scored.current = res.scannedAt;
        scoreScan(mergeResults(res, await (boardsRead.current ?? Promise.resolve(null))) ?? res);
      }
    }, 800);
    return () => clearInterval(t);
  }, [browserBusy, scoreScan, widen]);
  const progress = browserBusy && browserScan ? scanSummary(browserScan) : null;

  async function dismissRole(r: ScanRole) {
    if (!uid) return;
    await mergeDoc(paths.discoverSeen(uid), { dismissed: { [seenKey(r.url)]: p.today } });
  }

  const tabs = [
    { key: "unscored" as Tab, label: "Unscored", badge: pending.length ? { n: pending.length } : undefined },
    { key: "boards" as Tab, label: "Companies & boards", badge: boards.length + jobBoards.length + (seek?.searches.length ?? 0) ? { n: boards.length + jobBoards.length + (seek?.searches.length ?? 0) } : undefined },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Find jobs" title="Matches" intro="Find roles that match your profile. Free, no tokens spent."
        actions={
          <button type="button" onClick={scan} disabled={inProgress || (boards.length === 0 && jobBoards.length === 0 && !(seek && ext))} className="btn-primary btn-sm" title={ext && !ext.signedIn ? "Connect the extension first — click its icon" : undefined}><Radar className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {inProgress ? "Scanning…" : result ? "Scan again" : "Scan now"}</button>
        } />

      <details className="group -mt-3 text-sm text-jh-mute">
        <summary className="cursor-pointer list-none text-jh-ink underline-offset-2 hover:underline">How scanning works</summary>
        <p className="mt-1 max-w-prose leading-relaxed">The scan reads your portals&rsquo; careers pages and job boards; what you keep lands in the Pipeline inbox, what you skip never comes back.</p>
      </details>

      <AiHunt user={user ?? null} workbook={workbook ?? null} today={p.today} known={huntKnown} places={places} seed={huntSeed} />

      {tracked.starter && (
        <p className="text-sm text-jh-mute" role="note">Scanning the <span className="text-jh-ink">starter list</span>: {lines(tracked.text).length} companies from career-ops&rsquo; defaults, mostly AI and tech. Make it yours under <Link href="/portals?section=tracked" className="link text-sm">Tracked companies</Link>: keep what fits, delete the rest, add your own.</p>
      )}
      {workbookLoading ? null : boards.length === 0 && jobBoards.length === 0 && !seek ? (
        <div className="card p-6"><EmptyState title="Nothing to scan yet" body="Add your tracked companies with their careers page URLs, and the archetypes or title filter that say which postings are yours." action={<><Link href="/portals?section=tracked" className="btn-secondary btn-sm">Tracked companies</Link><Link href="/portals?section=title-filter" className="btn-secondary btn-sm">Title filter</Link></>} /></div>
      ) : (
        <>
          <p className="text-sm text-jh-mute">
            <Mono className="text-jh-ink">{boards.length}</Mono> careers page{boards.length === 1 ? "" : "s"}{companiesWithoutUrl > 0 && <> · <Mono>{companiesWithoutUrl}</Mono> tracked compan{companiesWithoutUrl === 1 ? "y" : "ies"} without a URL (not scanned)</>}
            {include.length > 0 ? <> · title filter: <span className="text-jh-ink">{include.join(" · ")}</span></> : <> · <Link href="/portals?section=title-filter" className="link text-sm">no title filter</Link> — your archetypes decide</>}
            {exclude.length > 0 && <> · negative: {exclude.join(" · ")}</>}
            {" · "}<Link href="/portals?section=scan-filters" className="link text-sm">{filters.location_filter?.allow?.length ? `roles in ${filters.location_filter.allow.join(" · ")}` : "roles from anywhere"}</Link>{filters.max_posting_age_days > 0 ? `, posted in the last ${filters.max_posting_age_days} days` : ""}
            {hiddenTotal(hidden) > 0 && <> · hidden: {hiddenLine(hidden)}</>}
            {byDescription && <> · <Link href="/portals?section=description-filters" className="link text-sm">description filters</Link> hid {byDescription}</>}
          </p>

          {(mostlyElsewhere || noPlace) && !inProgress && (
            <section className="card p-4" aria-label="Location">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />
                <div className="min-w-0 space-y-3">
                  <div className="space-y-1">
                    <p className="font-display text-ui font-semibold text-jh-ink">{mostlyElsewhere ? `Most roles from your portals are outside ${places.join(" · ")}` : "No location set — you're seeing roles from anywhere"}</p>
                    <p className="max-w-prose text-sm leading-relaxed text-jh-mute">
                      {mostlyElsewhere
                        ? <><Mono className="text-jh-ink">{hidden.location}</Mono> of <Mono>{hidden.location + readable}</Mono> roles were hidden as elsewhere. The location filter can only hide what your sources return, and {tracked.starter ? "the starter list is mostly US tech companies" : "your tracked companies mostly hire in other places"}. Add sources that hire where you are.</>
                        : <>{tracked.starter ? "The starter list is mostly US tech companies, so most roles will be US-based." : "Every location passes."} Set the countries or cities you can work in and the scan keeps only those.</>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {noPlace && <Link href="/portals?section=scan-filters" className="btn-secondary btn-sm"><MapPin className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Set your location</Link>}
                    {mostlyElsewhere && localBoards.length > 0 && boardsAdded.length === 0 && (
                      <button type="button" onClick={() => void addLocalBoards()} disabled={addingBoards || !uid} className="btn-secondary btn-sm" title={localBoards.join(", ")}>{addingBoards ? "Adding…" : `Add ${localBoards.length} local job board${localBoards.length === 1 ? "" : "s"}`}</button>
                    )}
                    {mostlyElsewhere && <button type="button" onClick={huntHere} className="btn-secondary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Hunt in {places[0]}{places.length > 1 ? ` +${places.length - 1}` : ""}</button>}
                    <Link href="/portals?section=tracked" className="btn-secondary btn-sm">Edit tracked companies</Link>
                  </div>
                  {mostlyElsewhere && localBoards.length > 0 && boardsAdded.length === 0 && <p className="text-xs text-jh-mute">Boards for your area: {localBoards.join(" · ")}.</p>}
                  {boardsAdded.length > 0 && <p className="text-xs text-jh-body" role="status">Added {boardsAdded.join(" · ")} to your <Link href="/portals?section=job-boards" className="link text-xs">job boards</Link>. Scan again to read them.</p>}
                  {mostlyElsewhere && localBoards.length === 0 && boardsAdded.length === 0 && <p className="text-xs text-jh-mute">No built-in job board covers {places.join(" · ")} yet — the AI hunt searches there, or add local companies&rsquo; careers pages under Tracked companies.</p>}
                </div>
              </div>
            </section>
          )}

          {progress && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-jh-mute" role="status">
              <span>Reading in your browser — <Mono className="text-jh-ink">{progress.done}</Mono> of <Mono>{progress.total}</Mono> boards{progress.reading.length ? <> · now {progress.reading.slice(0, 2).join(", ")}</> : null}</span>
              <button type="button" onClick={() => cancelScan()} className="quiet text-sm">Stop</button>
            </p>
          )}
          {engine === "browser" && browserScan?.finishedAt && browserScan.needsPermission.length > 0 && (
            <p className="text-sm text-jh-mute" role="status"><Mono className="text-jh-ink">{browserScan.needsPermission.length}</Mono> site{browserScan.needsPermission.length === 1 ? " wasn't" : "s weren't"} read: the extension needs your OK first. Click its icon → <span className="text-jh-ink">My portals</span> → <span className="text-jh-ink">Allow</span>, then scan again.</p>
          )}
          <Segmented items={tabs} value={tab} onChange={setTab} fill label="Matches views" />
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}

          {scoring && (
            <p className="text-sm text-jh-mute" role="status"><Gauge className="inline h-4 w-4 align-[-3px]" strokeWidth={1.5} aria-hidden /> Quick score on the new roles — <Mono className="text-jh-ink">{scoring.done}</Mono> of <Mono>{scoring.total}</Mono>. {TRIAGE_PASS_MIN} or more lands in your Pipeline inbox; the rest wait there under Needs review.</p>
          )}
          {!scoring && (sent > 0 || review > 0) && (
            <p className="text-sm text-jh-mute" role="status"><Inbox className="inline h-4 w-4 align-[-3px]" strokeWidth={1.5} aria-hidden /> <Link href="/pipeline?tab=inbox" className="link text-sm">Pipeline inbox</Link>: <Mono className="text-jh-ink">{sent}</Mono> passed the quick score · <Mono className="text-jh-ink">{review}</Mono> need{review === 1 ? "s" : ""} review{closed ? <> · <Mono>{closed}</Mono> closed and dropped</> : null}.</p>
          )}

          {tab === "unscored" && pending.length === 0 && (
            <div className="card p-6"><EmptyState title={!result ? "Not scanned yet" : scoring ? "Quick score running…" : "No fresh matches — yet."} body={!result ? (ext ? "Scan now opens each careers page in a hidden tab in this browser and reads it as you'd see it. New roles get a quick score and land in your Pipeline inbox." : "Scan now reads every portal on Greenhouse, Ashby, Lever, Workable, SmartRecruiters or Workday, and your job boards. New roles get a quick score and land in your Pipeline inbox.") : `Every new role from the last scan has a quick score and is in your Pipeline inbox.${hiddenTotal(hidden) > 0 ? ` Your scan filters hid ${hiddenTotal(hidden)}.` : ""}`} action={result ? (hiddenTotal(hidden) > 0 ? <><Link href="/pipeline?tab=inbox" className="btn-secondary btn-sm">Open inbox</Link><Link href="/portals?section=scan-filters" className="btn-secondary btn-sm">Scan filters</Link></> : <Link href="/pipeline?tab=inbox" className="btn-secondary btn-sm">Open inbox</Link>) : undefined} /></div>
          )}
          {tab === "unscored" && pending.length > 0 && (
            <section className="space-y-3" aria-label="Unscored">
              {manual && <p className="text-sm text-jh-mute">Quick score is manual (<Link href="/scheduled-scans" className="link text-sm">Schedule</Link>): tick the roles worth a look, then Quick score — only those spend.</p>}
              <details className="group text-sm text-jh-mute">
                <summary className="cursor-pointer list-none text-jh-ink underline-offset-2 hover:underline">What&rsquo;s a quick score?</summary>
                <p className="mt-1 max-w-prose leading-relaxed">A fast first read of each new role against your targets: a small AI call that says keep or skip, and why. The ones worth a look land in your Pipeline inbox for a full evaluation. It is not the full score; that comes when you evaluate.</p>
              </details>
              <SectionHeading count={pending.length} right={(() => { const sel = pending.filter((r) => picked.has(r.url)); const go = sel.length ? sel : pending; return <button type="button" onClick={() => { void scoreRoles(go.slice(0, SCORE_PER_SCAN)); setPicked(new Set()); }} disabled={!!scoring} className="btn-secondary btn-sm"><Gauge className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Quick score {sel.length ? `${Math.min(sel.length, SCORE_PER_SCAN)} selected` : Math.min(pending.length, SCORE_PER_SCAN)}</button>; })()}>Keyword match — not yet scored</SectionHeading>
              <ol className="rows">
                {pending.slice(0, 200).map((r) => (
                  <li key={r.url} className="row grid-cols-[1.75rem_minmax(0,1fr)_auto]">
                    <input type="checkbox" checked={picked.has(r.url)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(r.url)) n.delete(r.url); else n.add(r.url); return n; })} aria-label={`Select ${r.company}, ${r.role}`} />
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                      <span className="block truncate font-display text-ui font-semibold text-jh-ink">{r.role}</span>
                      <span className="block truncate text-sm text-jh-mute">{[r.company, r.location, r.postedAt ? `posted ${fmtDate(r.postedAt)}` : ""].filter(Boolean).join(" · ")}</span>
                    </a>
                    <span className="flex items-center gap-1">
                      <button type="button" onClick={() => scoreRoles([r])} disabled={!!scoring} className="btn-secondary btn-sm"><Gauge className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Quick score</button>
                      <button type="button" onClick={() => dismissRole(r)} className="icon-btn" aria-label={`Skip ${r.company} ${r.role}`} title="Skip — never show again"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-xs text-jh-mute">{result ? `From the scan of ${fmtDateTime(result.scannedAt)}${engine === "browser" ? " in your browser" : ""}. ` : ""}{manual ? "With a manual quick score nothing is scored until you press Quick score" : `A scan you run here gets a quick score automatically, up to ${SCORE_PER_SCAN} roles at a time`}{duplicates ? `; ${duplicates} already on your tracker or seen before were skipped` : ""}.</p>
            </section>
          )}

          {tab === "boards" && (
            <section className="space-y-3" aria-label="Boards">
              <SectionHeading count={boards.length}>Tracked companies</SectionHeading>
              <ol className="rows">
                {boards.map((b) => {
                  const r = result?.boards.find((x) => x.url === b.url);
                  return (
                    <li key={b.url} className="row grid-cols-[minmax(0,1fr)_auto]">
                      <span className="min-w-0">
                        <span className="block truncate font-display text-ui font-semibold text-jh-ink">{b.name || hostOf(b.url)}</span>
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
                          <span className="block truncate font-display text-ui font-semibold text-jh-ink">{n}</span>
                          <span className="block truncate text-sm text-jh-mute">{!r ? (inProgress ? "scanning…" : "not scanned yet") : r.status === "ok" ? <>{r.atsLabel} · <Mono className="text-jh-ink">{r.total}</Mono> open · <Mono className="text-jh-ink">{r.matched}</Mono> match your titles</> : <span className="text-jh-red">{r.error}</span>}</span>
                        </span>
                        {r?.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Open ${n}`}><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a> : <span />}
                      </li>
                    );
                  })}
                </ol>
              </>)}
              {seek && (<>
                <SectionHeading count={seek.searches.length}>SEEK searches</SectionHeading>
                <ol className="rows">
                  {seek.searches.map((s) => {
                    const name = seekSearchName(s);
                    const r = result?.boards.find((x) => x.kind !== "board" && x.name === name);
                    return (
                      <li key={name} className="row grid-cols-[minmax(0,1fr)_auto]">
                        <span className="min-w-0">
                          <span className="block truncate font-display text-ui font-semibold text-jh-ink">{name}</span>
                          <span className="block truncate text-sm text-jh-mute">{!ext ? "runs in your browser — SEEK blocks requests from our servers, so install the JobHackers extension to search it" : !r ? (inProgress ? "scanning…" : "not scanned yet") : r.status === "ok" ? <><Mono className="text-jh-ink">{r.total}</Mono> found · <Mono className="text-jh-ink">{r.matched}</Mono> match your titles{r.note ? ` (${r.note})` : ""}</> : <span className="text-jh-red">{r.error}</span>}</span>
                        </span>
                        <a href={seekSearchUrl(s)} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Open ${name}`}><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /></a>
                      </li>
                    );
                  })}
                </ol>
              </>)}
              <p className="text-xs text-jh-mute">Readable feeds: Greenhouse, Ashby, Lever, Workable, SmartRecruiters and Workday — the public job-board APIs. Any other careers page is read the way career-ops&rsquo; scan reads it: the board it embeds, else the page itself as a listing (its posting links and the next few pages), else the vendors tried with the company&rsquo;s name. A page that draws its list with script, or puts up a bot wall, stays a link you open yourself. Edit the list under <Link href="/portals?section=tracked" className="link text-xs">Tracked companies</Link>.</p>
            </section>
          )}
        </>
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

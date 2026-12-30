"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, Inbox } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import type { Workbook } from "@/lib/pipeline/types";
import { sharedUrl } from "@/lib/extension/share";
import { companyFromHost, urlKey } from "@/lib/extension/inbox";
import type { CaptureJob, CaptureListing, CapturePosting, CaptureResult, InboxItem, InboxRequest, InboxResponse, TrackCompanyResponse } from "@/lib/extension/contract";
import { EmptyState, fmtDate } from "@/components/pipeline/shared";
import { appHref } from "@/lib/pipeline/routes";
import { toSearchArchetypes, type SearchProfile } from "@/lib/search/expand";
import { titleMatchFor } from "@/lib/discover/scanInput";
import { useText } from "@/components/text/TextProvider";
import { ADDING_TEXT } from "@/lib/text/adding";

// /capture — where a shared link lands (the PWA's share target), and a paste-a-link page in its own right. The server
// reads the page and the member gets the extension's choices: Inbox, Evaluate, Track this company. Rows already on the
// tracker are recognised by URL, the same way the popup does it.
export default function CaptureView() {
  const tx = useText(ADDING_TEXT);
  const q = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const p = usePipeline();
  const { data: workbook } = useLiveDoc<Workbook>(user?.uid ? paths.workbook(user.uid) : null);
  const shared = useMemo(() => sharedUrl({ url: q.get("url"), text: q.get("text"), title: q.get("title") }), [q]);
  const [url, setUrl] = useState(shared ?? "");
  const [result, setResult] = useState<CaptureResult | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const onTracker = (u: string) => p.applications.find((a) => a.url && urlKey(a.url) === urlKey(u))?.id ?? null;
  // A listing's roles match the archetypes (Targets › Target roles), as the scan's do — the Primary role until any are read.
  const { data: searchProfile } = useLiveDoc<SearchProfile>(user?.uid ? paths.searchProfile(user.uid) : null);
  const match = useMemo(() => titleMatchFor(workbook, toSearchArchetypes(searchProfile)), [workbook, searchProfile]);

  async function api<T>(path: string, body: unknown): Promise<T> {
    const token = await user!.getIdToken();
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error((await res.text()) || `The server answered ${res.status}.`);
    return (await res.json()) as T;
  }

  async function read(target = url) {
    if (!user || !target.trim()) return;
    setReading(true); setError(null); setResult(null);
    try { setResult(await api<CaptureResult>("/api/capture", { url: target.trim(), ...match })); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't read that page."); }
    finally { setReading(false); }
  }
  // A shared link reads itself as soon as we're signed in.
  useEffect(() => { if (shared && user && !result && !reading && !error) void read(shared); }, [shared, user]); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival

  async function toInbox(items: InboxItem[], key: string, thenOpen = false) {
    setBusy(key); setNotes((n) => ({ ...n, [key]: "" }));
    try {
      const body: InboxRequest = { items, today: p.today, via: "share" };
      const r = await api<InboxResponse>("/api/extension/inbox", body);
      const first = r.added[0] ?? r.existing[0];
      if (thenOpen && first) { router.push(appHref(first.id)); return; }
      setNotes((n) => ({ ...n, [key]: r.added.length ? `${r.added.length} in your inbox as Discovered.` : "Already on your tracker." }));
    } catch (e) { setNotes((n) => ({ ...n, [key]: `✕ ${e instanceof Error ? e.message : "Couldn't add it."}` })); }
    finally { setBusy(null); }
  }
  async function track(r: CaptureListing) {
    setBusy("track");
    try {
      const name = r.board?.slug && !/\//.test(r.board.slug) ? r.board.slug : companyFromHost(r.url);
      const t = await api<TrackCompanyResponse>("/api/extension/track-company", { name, url: r.url });
      setNotes((n) => ({ ...n, track: t.added ? `Tracked as “${t.line}” — the scan will cover it.` : "Already in Target companies." }));
    } catch (e) { setNotes((n) => ({ ...n, track: `✕ ${e instanceof Error ? e.message : "Couldn't track it."}` })); }
    finally { setBusy(null); }
  }

  const itemFromPosting = (r: CapturePosting): InboxItem => ({ url: r.posting.finalUrl || r.url, title: r.posting.title || "Untitled posting", company: r.posting.company || companyFromHost(r.url), location: r.posting.location, postedAt: r.posting.postedAt, text: r.posting.text, liveness: r.posting.liveness });
  const itemFromJob = (r: CaptureListing, j: CaptureJob): InboxItem => ({ url: j.url, title: j.title, company: r.board?.slug && !/\//.test(r.board.slug) ? r.board.slug : companyFromHost(r.url), location: j.location, postedAt: j.postedAt });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="JobHacking" title={tx("adding.capture.capture")} intro={tx("adding.capture.a-posting-or-a-careers-page")} />

      <form onSubmit={(e) => { e.preventDefault(); void read(); }} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="cap-url">{tx("adding.capture.link")}</label>
        <input id="cap-url" className="field h-11 flex-1 py-0" type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="btn-primary h-11" disabled={reading || !url.trim()}>{reading ? tx("adding.capture.reading") : tx("adding.capture.read-it")}</button>
      </form>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}

      {result?.kind === "none" && <div className="card p-6"><EmptyState title={result.title || tx("adding.capture.this-page")} body={result.listingUrl ? `Nothing to keep on this page — its job list is behind “${result.listingLabel || "its search page"}”.` : tx("adding.capture.nothing-to-keep-here-if-the", { reason: result.reason })} action={result.listingUrl ? <button type="button" className="btn-secondary btn-sm" onClick={() => { setUrl(result.listingUrl!); void read(result.listingUrl!); }}>Read {result.listingLabel || tx("adding.capture.the-job-list")}</button> : undefined} /></div>}

      {result?.kind === "posting" && (() => {
        const r = result, po = r.posting, have = onTracker(po.finalUrl || r.url);
        const facts = [po.company, po.location, po.postedAt ? `posted ${fmtDate(po.postedAt)}` : "", po.closesAt ? `closes ${fmtDate(po.closesAt)}` : ""].filter(Boolean).join(" · ");
        const live = po.liveness.result;
        return (
          <section className="card space-y-3 p-6" aria-label="Posting">
            <h2 className="font-display text-lg font-semibold text-jh-ink">{po.title || "Untitled posting"}</h2>
            {facts && <p className="text-sm text-jh-mute">{facts}</p>}
            <p className="text-sm"><span className={`rounded-full border px-2 py-0.5 text-xs ${live === "active" ? "border-rb-green-dark/30 bg-rb-green-soft text-rb-green-dark" : live === "closed" ? "border-jh-red/30 bg-jh-red-soft text-jh-red" : "border-jh-line bg-jh-mist text-jh-mute"}`}>{live === "active" ? tx("adding.capture.open") : live === "closed" ? tx("adding.capture.closed") : tx("adding.capture.unsure")}</span> <span className="text-jh-mute">{po.liveness.evidence}</span></p>
            {r.confidence !== "high" && <p className="text-xs text-jh-mute">{r.confidence === "medium" ? tx("adding.capture.looks-like-a-posting-from-its") : tx("adding.capture.this-may-not-be-a-job")}</p>}
            <div className="flex flex-wrap items-center gap-3">
              {have ? <Link href={appHref(have)} className="btn-primary btn-sm">{tx("adding.capture.already-on-your-tracker-open-the")}</Link> : <>
                <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => toInbox([itemFromPosting(r)], "posting")}><Inbox className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy === "posting" ? tx("adding.capture.adding") : tx("adding.capture.add-to-inbox")}</button>
                <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => toInbox([itemFromPosting(r)], "posting", true)}>{tx("adding.capture.evaluate")}</button>
              </>}
              <a href={po.finalUrl || r.url} target="_blank" rel="noopener noreferrer" className="quiet inline-flex items-center gap-1 text-sm">{tx("adding.capture.open-the-page")}{" "}<ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></a>
            </div>
            {notes.posting && <p role="status" className="text-sm text-jh-mute">{notes.posting}</p>}
          </section>
        );
      })()}

      {result?.kind === "listing" && (() => {
        const r = result;
        const fresh = r.jobs.filter((j) => j.matches && !onTracker(j.url));
        return (
          <section className="space-y-3" aria-label="Roles on the page">
            <div className="card space-y-2 p-6">
              <h2 className="font-display text-lg font-semibold text-jh-ink">{r.title || tx("adding.capture.open-roles")}</h2>
              <p className="text-sm text-jh-mute">{r.total} role{r.total === 1 ? "" : "s"}{" "}{tx("adding.capture.on-this-page")}{r.next ? ` ${tx("adding.capture.theres-a-next-page")}` : ""}{match.archetypes.length || match.include.length ? ` ${tx("adding.capture.match-your-titles", { matched: String(r.matched) })}` : ""}.</p>
              <div className="flex flex-wrap items-center gap-3">
                {fresh.length > 1 && <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => toInbox(fresh.map((j) => itemFromJob(r, j)), "all")}><Inbox className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy === "all" ? tx("adding.capture.adding") : tx("adding.capture.add-all-matching-to-inbox", { count: String(fresh.length) })}</button>}
                <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => track(r)}>{r.board ? tx("adding.capture.track-this-company", { label: r.board.label }) : tx("adding.capture.track-this-careers-page")}</button>
              </div>
              {(notes.all || notes.track) && <p role="status" className="text-sm text-jh-mute">{[notes.all, notes.track].filter(Boolean).join(" ")}</p>}
            </div>
            <ol className="rows">
              {r.jobs.map((j, i) => { const have = onTracker(j.url); const key = `job-${i}`; return (
                <li key={j.url} className={`row grid-cols-[minmax(0,1fr)_auto] ${j.matches ? "" : "opacity-60"}`}>
                  <a href={j.url} target="_blank" rel="noopener noreferrer" className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                    <span className="block truncate font-display text-ui font-semibold text-jh-ink">{j.title}</span>
                    <span className="block truncate text-sm text-jh-mute">{[j.location, j.postedAt ? `posted ${fmtDate(j.postedAt)}` : "", notes[key]].filter(Boolean).join(" · ")}</span>
                  </a>
                  {have || notes[key]?.startsWith("1 ") ? <Link href={have ? appHref(have) : "/pipeline"} className="quiet text-sm">{tx("adding.capture.on-tracker")}</Link>
                    : <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => toInbox([itemFromJob(r, j)], key)}><Inbox className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy === key ? tx("adding.capture.adding") : tx("adding.capture.add-to-inbox")}</button>}
                </li>
              ); })}
            </ol>
          </section>
        );
      })()}
    </div>
  );
}

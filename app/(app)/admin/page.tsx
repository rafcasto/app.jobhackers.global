"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Coins, Mail, MailPlus, MousePointerClick, ShieldCheck, Sliders, Trash2, UserRoundX, Users } from "lucide-react";
import EmailsTab from "@/components/access/EmailsTab";
import InvitesTab from "@/components/access/InvitesTab";
import OutboundTab from "@/components/access/OutboundTab";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState, Mono, SectionHeading } from "@/components/pipeline/shared";
import { ConfirmBand } from "@/components/tracker/Sheet";
import type { MemberRow } from "@/app/api/admin/members/route";
import type { UsageReport, UsageBucket } from "@/app/api/admin/usage/route";
import type { ModelsResponse } from "@/app/api/admin/models/route";
import { MODE_LABEL, isModeName } from "@/lib/anthropic/models";

type Tab = "members" | "invites" | "emails" | "outbound" | "usage" | "models";
type Days = "7" | "30" | "90";

// The admin portal: the members (two switches, one irreversible action), what the engine cost per member and per
// mode, and which model runs which mode. Everything through the Admin SDK routes (app/api/admin/*), so Firestore
// rules stay owner-only for everyone else.
export default function AdminPage() {
  const { user, isAdmin, loading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("members");
  useEffect(() => { if (!loading && !isAdmin) router.replace("/today"); }, [loading, isAdmin, router]);

  const call = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    if (!user) throw new Error("Sign in.");
    const token = await user.getIdToken();
    const res = await fetch(path, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, "content-type": "application/json" } });
    if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
    return res.json() as Promise<T>;
  }, [user]);

  if (loading || !isAdmin) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Admin" intro="Who has an account, who is invited, who went on to jobhackers.global, what the engine cost, and which model runs each mode." />
      {/* Six tabs are wider than a phone: they scroll in their own strip. */}
      <div className="overflow-x-auto"><div className="min-w-max"><Segmented items={[{ key: "members" as Tab, label: "Members", icon: Users }, { key: "invites" as Tab, label: "Invites", icon: MailPlus }, { key: "emails" as Tab, label: "Emails", icon: Mail }, { key: "outbound" as Tab, label: "Clicks", icon: MousePointerClick }, { key: "usage" as Tab, label: "Usage", icon: Coins }, { key: "models" as Tab, label: "Models", icon: Sliders }]} value={tab} onChange={setTab} fill label="Admin views" /></div></div>
      {tab === "members" && <MembersTab call={call} selfUid={user?.uid} />}
      {tab === "invites" && <InvitesTab call={call} />}
      {tab === "emails" && <EmailsTab call={call} />}
      {tab === "outbound" && <OutboundTab call={call} />}
      {tab === "usage" && <UsageTab call={call} />}
      {tab === "models" && <ModelsTab call={call} />}
    </div>
  );
}

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;

// ---- Members ----
function MembersTab({ call, selfUid }: { call: Call; selfUid?: string }) {
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try { setMembers((await call<{ members: MemberRow[] }>("/api/admin/members")).members); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't load members."); setMembers((m) => m ?? []); }
  }, [call]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function set(uid: string, patch: { admin?: boolean; disabled?: boolean }) {
    setBusy(uid); setError(null);
    try { await call("/api/admin/members", { method: "POST", body: JSON.stringify({ uid, ...patch }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't update."); }
    finally { setBusy(null); }
  }
  async function remove(m: MemberRow) {
    setBusy(m.uid); setError(null);
    try { await call("/api/admin/members", { method: "DELETE", body: JSON.stringify({ uid: m.uid }) }); setRemoving(null); setNotice(`${m.email || m.uid} removed — account, profile, pipeline, contacts and messages.`); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't remove the member."); }
    finally { setBusy(null); }
  }

  const total = members?.length ?? 0;
  const active = members?.filter((m) => m.applications > 0 || m.sections > 0).length ?? 0;
  const apps = members?.reduce((a, m) => a + m.applications, 0) ?? 0;
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "—");

  return (
    <div className="space-y-8">
      <Tiles items={[["Members", total], ["Active", active], ["Applications", apps]]} />
      {error && <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-jh-red"><span>{error}</span><button type="button" onClick={load} className="quiet">Try again</button></p>}
      {notice && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> {notice}</p>}
      {members === null ? <p className="text-jh-mute animate-pulse">Loading…</p> : members.length === 0 ? (
        <div className="card p-6"><EmptyState title={error ? "Couldn't reach the member list" : "No members yet"} body={error ? "The message above says why. Usually the service-account variable is missing where this site runs." : "Accounts appear here as people accept their invitations."} /></div>
      ) : (
        <section className="space-y-3" aria-label="Members">
          <SectionHeading count={members.length}>Everyone</SectionHeading>
          <ol className="rows">
            {members.map((m) => {
              const self = m.uid === selfUid;
              return (
                <li key={m.uid} className={`row grid-cols-[minmax(0,1fr)_auto] ${m.disabled ? "opacity-60" : ""}`}>
                  <div className="min-w-0">
                    <p className="truncate font-display text-ui font-semibold text-jh-ink">{m.name || m.email} {m.name && <span className="font-body text-sm font-normal text-jh-mute">· {m.email}</span>}</p>
                    <p className="truncate text-sm text-jh-mute">
                      joined {fmt(m.createdAt)} · seen {fmt(m.lastSignIn)} · <Mono>{m.sections}</Mono> sections · <Mono>{m.applications}</Mono> apps · <Mono>{m.contacts}</Mono> contacts · <Mono>{m.touches}</Mono> messages
                      {m.providers.includes("google.com") && " · Google"}{m.disabled && " · disabled"}{m.error && <span className="text-jh-red"> · counts unavailable</span>}
                    </p>
                    {removing === m.uid && <div className="mt-3"><ConfirmBand text={`Remove ${m.email || "this member"} and everything they stored? There is no undo.`} confirmLabel="Remove member" cancelLabel="Keep" onConfirm={() => remove(m)} onCancel={() => setRemoving(null)} busy={busy === m.uid} /></div>}
                  </div>
                  <div className="flex items-center gap-1 self-start">
                    {m.admin && <span className="pill-visible hidden sm:inline-flex"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> admin</span>}
                    <button type="button" onClick={() => set(m.uid, { admin: !m.admin })} disabled={busy === m.uid || self} className={`icon-btn ${m.admin ? "text-jh-ink" : ""}`} aria-pressed={m.admin} aria-label={m.admin ? `Revoke admin from ${m.email}` : `Make ${m.email} an admin`} title={m.admin ? "Revoke admin" : "Make admin"}><ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                    <button type="button" onClick={() => set(m.uid, { disabled: !m.disabled })} disabled={busy === m.uid || self} className="icon-btn" aria-pressed={m.disabled} aria-label={m.disabled ? `Re-enable ${m.email}` : `Disable ${m.email}`} title={m.disabled ? "Re-enable" : "Disable sign-in"}><UserRoundX className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                    <button type="button" onClick={() => setRemoving(removing === m.uid ? null : m.uid)} disabled={busy === m.uid || self || m.admin} className="icon-btn icon-btn-danger" aria-expanded={removing === m.uid} aria-label={`Remove ${m.email} and all their data`} title={m.admin ? "Revoke admin first" : "Remove member and all their data"}><Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-jh-mute">Admin and disabled take effect at the member&rsquo;s next sign-in. Removing a member deletes their account and every document they stored. You can&rsquo;t change your own switches here; revoke admin before removing an admin.</p>
        </section>
      )}
    </div>
  );
}

// ---- Usage: the ledger, summed ----
const usd = (n: number) => (n < 0.01 && n > 0 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
const tokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}k` : String(n));
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

function UsageTab({ call }: { call: Call }) {
  const [days, setDays] = useState<Days>("30");
  // The answer is kept with the period it answers, so switching periods shows "summing…" without a reset in the effect.
  const [loaded, setLoaded] = useState<{ days: Days; report?: UsageReport; error?: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    call<UsageReport>(`/api/admin/usage?days=${days}`).then((r) => { if (live) setLoaded({ days, report: r }); }).catch((e) => { if (live) setLoaded({ days, error: e instanceof Error ? e.message : "Couldn't load usage." }); });
    return () => { live = false; };
  }, [call, days]);
  const report = loaded?.days === days ? loaded.report ?? null : null;
  const error = loaded?.days === days ? loaded.error ?? null : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Days> items={[{ key: "7", label: "7 days" }, { key: "30", label: "30 days" }, { key: "90", label: "90 days" }]} value={days} onChange={setDays} label="Usage period" />
        {report && <p className="text-xs text-jh-mute">{new Date(report.from).toLocaleDateString()} – {new Date(report.to).toLocaleDateString()}{report.truncated ? " · the window had more rows than were read; totals are a floor" : ""}</p>}
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {!report && !error ? <p className="text-jh-mute animate-pulse">Summing the ledger…</p> : report && (
        <>
          <Tiles items={[["Cost", usd(report.total.costUsd)], ["Calls", report.total.calls], ["Input tokens", tokens(report.total.inputTokens)], ["Output tokens", tokens(report.total.outputTokens)], ["Cache reads", tokens(report.total.cacheReadTokens)], ["Web searches", report.total.webSearches]]} cols={6} />
          {report.total.calls === 0 ? <div className="card p-6"><EmptyState title="No usage in this period" body="Every model call lands here as it happens — an evaluation, a quick score, a draft, an intake." /></div> : (
            <>
              <UsageTable title="Per member" rows={report.byUser} keyLabel="Member" extra={(b) => {
                const u = b as UsageReport["byUser"][number];
                const modes = Object.entries(u.byMode).sort((a, c) => c[1] - a[1]);
                return open === u.key ? <ul className="mt-2 space-y-0.5 text-xs text-jh-mute">{modes.map(([m, c]) => <li key={m}>{isModeName(m) ? MODE_LABEL[m] : m} · {usd(c)}</li>)}</ul> : null;
              }} onRow={(k) => setOpen(open === k ? null : k)} />
              <UsageTable title="Per mode" rows={report.byMode} keyLabel="Mode" />
              <UsageTable title="Per model" rows={report.byModel} keyLabel="Model" />
              <section className="space-y-3" aria-label="Per day">
                <SectionHeading count={report.byDay.length}>Per day</SectionHeading>
                <ol className="rows">
                  {report.byDay.slice().reverse().map((d) => (
                    <li key={d.day} className="row grid-cols-[7rem_minmax(0,1fr)_auto]">
                      <Mono className="pt-1">{d.day}</Mono>
                      <span className="text-sm text-jh-mute"><Mono className="text-jh-ink">{d.calls}</Mono> call{d.calls === 1 ? "" : "s"}</span>
                      <Mono className="text-jh-ink">{usd(d.costUsd)}</Mono>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
          <p className="text-xs text-jh-mute">Prices are Anthropic&rsquo;s first-party API rates per model (input, output, cache write, cache read) plus a cent per web search; the ledger holds one line per call, written by the server as it ends.</p>
        </>
      )}
    </div>
  );
}

function UsageTable({ title, rows, keyLabel, extra, onRow }: { title: string; rows: UsageBucket[]; keyLabel: string; extra?: (b: UsageBucket) => React.ReactNode; onRow?: (key: string) => void }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <SectionHeading count={rows.length}>{title}</SectionHeading>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th className="section-label pb-2">{keyLabel}</th><th className="section-label pb-2 text-right">Calls</th><th className="section-label pb-2 text-right">In</th><th className="section-label pb-2 text-right">Out</th><th className="section-label pb-2 text-right">Cache read</th><th className="section-label pb-2 text-right">Searches</th><th className="section-label pb-2 text-right">Cost</th><th className="section-label pb-2 text-right">Last</th></tr></thead>
          <tbody className="divide-y divide-jh-line border-t border-jh-line">
            {rows.map((b) => (
              <tr key={b.key} className={onRow ? "cursor-pointer hover:bg-jh-mist/60" : ""} onClick={onRow ? () => onRow(b.key) : undefined}>
                <td className="py-2 pr-3"><span className="font-display font-semibold text-jh-ink">{b.label}</span>{extra?.(b)}</td>
                <td className="py-2 text-right"><Mono className="text-jh-ink">{b.calls}</Mono></td>
                <td className="py-2 text-right"><Mono>{tokens(b.inputTokens)}</Mono></td>
                <td className="py-2 text-right"><Mono>{tokens(b.outputTokens)}</Mono></td>
                <td className="py-2 text-right"><Mono>{tokens(b.cacheReadTokens)}</Mono></td>
                <td className="py-2 text-right"><Mono>{b.webSearches}</Mono></td>
                <td className="py-2 text-right"><Mono className="text-jh-ink font-semibold">{usd(b.costUsd)}</Mono></td>
                <td className="py-2 pl-3 text-right"><Mono>{when(b.lastAt)}</Mono></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---- Models: which runs which mode ----
function ModelsTab({ call }: { call: Call }) {
  const [data, setData] = useState<ModelsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => { setError(null); try { setData(await call<ModelsResponse>("/api/admin/models")); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't load the model settings."); } }, [call]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function set(mode: string, model: string | null) {
    setBusy(mode); setError(null);
    try { await call("/api/admin/models", { method: "PUT", body: JSON.stringify({ mode, model }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); }
    finally { setBusy(null); }
  }

  if (error && !data) return <p role="alert" className="text-sm text-jh-red">{error}</p>;
  if (!data) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  const price = (id: string) => { const m = data.models.find((x) => x.id === id); return m ? `$${m.input.toFixed(2)} in · $${m.output.toFixed(2)} out per MTok` : ""; };
  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      <p className="text-sm text-jh-mute">career-ops&rsquo; spend tiers: the evaluation on the standard model, everything else on the economy one. A change reaches the next call within a minute. <Mono>default</Mono> marks a mode on its tier&rsquo;s default.</p>
      <section className="space-y-3" aria-label="Models per mode">
        <SectionHeading count={data.modes.length}>Modes</SectionHeading>
        <ol className="rows">
          {data.modes.map((m) => (
            <li key={m.mode} className="row grid-cols-[minmax(0,1fr)_auto]">
              <span className="min-w-0">
                <span className="block truncate font-display text-ui font-semibold text-jh-ink">{m.label} <Mono>{m.mode}</Mono></span>
                <span className="block truncate text-sm text-jh-mute">{m.pinned ? `Pinned to ${m.model} — its request forces a tool call, which only the economy model accepts.` : `${price(m.model)}${m.overridden ? ` · default is ${m.default}` : ""}`}</span>
              </span>
              <span className="flex items-center gap-2">
                {!m.overridden && !m.pinned && <Mono>default</Mono>}
                <select className="field h-10 w-56 py-0 text-sm" value={m.model} disabled={m.pinned || busy === m.mode} onChange={(e) => set(m.mode, e.target.value === m.default ? null : e.target.value)} aria-label={`Model for ${m.label}`}>
                  {data.models.map((x) => <option key={x.id} value={x.id}>{x.label}{x.id === m.default ? " (default)" : ""}</option>)}
                </select>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="space-y-3" aria-label="Prices">
        <SectionHeading count={data.models.length}>Prices, USD per million tokens</SectionHeading>
        <ol className="rows">
          {data.models.map((x) => <li key={x.id} className="row grid-cols-[minmax(0,1fr)_auto]"><span className="font-display text-ui font-semibold text-jh-ink">{x.label} <Mono>{x.id}</Mono> <span className="pill-neutral">{x.tier}</span></span><Mono>in {x.input.toFixed(2)} · out {x.output.toFixed(2)} · cache write {x.cacheWrite.toFixed(3)} · cache read {x.cacheRead.toFixed(3)}</Mono></li>)}
        </ol>
      </section>
    </div>
  );
}

function Tiles({ items, cols = 3 }: { items: [string, string | number][]; cols?: number }) {
  return (
    <ol className={`grid gap-2 ${cols === 6 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-3"}`} aria-label="Totals">
      {items.map(([l, n]) => <li key={l} className="rounded-sm px-3 py-2"><span className="font-display text-2xl font-semibold leading-none text-jh-ink tabular-nums">{n}</span><span className="section-label">{l}</span></li>)}
    </ol>
  );
}

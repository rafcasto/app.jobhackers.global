"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, PencilLine, ShieldCheck, Trash2, UserRoundX } from "lucide-react";
import Stats from "@/components/access/Stats";
import { EmptyState, SectionHeading } from "@/components/pipeline/shared";
import { ConfirmBand } from "@/components/tracker/Sheet";
import type { MemberRow } from "@/app/api/admin/members/route";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;

// The members: three switches (admin, editor, disabled) and one irreversible action.
export default function MembersTab({ call, selfUid }: { call: Call; selfUid?: string }) {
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

  async function set(uid: string, patch: { admin?: boolean; editor?: boolean; disabled?: boolean }) {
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
      {members && <Stats items={[["Members", total], ["Active", active], ["Applications", apps]]} />}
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
                <li key={m.uid} className={`row grid-cols-[minmax(0,1fr)_auto] py-3 ${m.disabled ? "opacity-60" : ""}`}>
                  <div className="min-w-0">
                    <div className="grid gap-x-6 gap-y-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                      <div className="min-w-0">
                        <p className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-display text-ui font-semibold text-jh-ink">{m.name || m.email}</span>
                          {m.admin && <span className="pill-visible shrink-0"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> admin</span>}
                          {m.editor && !m.admin && <span className="pill-visible shrink-0"><PencilLine className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> editor</span>}
                          {m.disabled && <span className="pill-neutral shrink-0">disabled</span>}
                        </p>
                        {m.name && <p className="truncate text-sm text-jh-body">{m.email}</p>}
                        <p className="text-xs text-jh-mute">Seen {fmt(m.lastSignIn)} · joined {fmt(m.createdAt)}{m.providers.includes("google.com") && " · Google"}</p>
                      </div>
                      {m.error ? <p className="text-sm text-jh-red">Counts unavailable</p> : (
                        <dl className="flex gap-3 lg:grid lg:w-80 lg:grid-cols-4">
                          {([["Sections", m.sections], ["Apps", m.applications], ["Contacts", m.contacts], ["Messages", m.touches]] as const).map(([label, n]) => (
                            <div key={label} className="flex flex-col-reverse lg:text-right"><dt className="text-xs text-jh-mute">{label}</dt><dd className={`font-mono text-sm tabular-nums ${n ? "text-jh-ink" : "text-jh-mute"}`}>{n}</dd></div>
                          ))}
                        </dl>
                      )}
                    </div>
                    {removing === m.uid && <div className="mt-3"><ConfirmBand text={`Remove ${m.email || "this member"} and everything they stored? There is no undo.`} confirmLabel="Remove member" cancelLabel="Keep" onConfirm={() => remove(m)} onCancel={() => setRemoving(null)} busy={busy === m.uid} /></div>}
                  </div>
                  <div className="flex items-center gap-1 self-start">
                    <button type="button" onClick={() => set(m.uid, { admin: !m.admin })} disabled={busy === m.uid || self} className={`icon-btn ${m.admin ? "text-jh-ink" : ""}`} aria-pressed={m.admin} aria-label={m.admin ? `Revoke admin from ${m.email}` : `Make ${m.email} an admin`} title={m.admin ? "Revoke admin" : "Make admin"}><ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                    <button type="button" onClick={() => set(m.uid, { editor: !m.editor })} disabled={busy === m.uid || m.admin} className={`icon-btn ${m.editor && !m.admin ? "text-jh-ink" : ""}`} aria-pressed={m.editor || m.admin} aria-label={m.editor ? `Remove editor from ${m.email}` : `Make ${m.email} an editor`} title={m.admin ? "Admins can already edit text" : m.editor ? "Remove editor" : "Make editor"}><PencilLine className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                    <button type="button" onClick={() => set(m.uid, { disabled: !m.disabled })} disabled={busy === m.uid || self} className="icon-btn" aria-pressed={m.disabled} aria-label={m.disabled ? `Re-enable ${m.email}` : `Disable ${m.email}`} title={m.disabled ? "Re-enable" : "Disable sign-in"}><UserRoundX className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                    <button type="button" onClick={() => setRemoving(removing === m.uid ? null : m.uid)} disabled={busy === m.uid || self || m.admin} className="icon-btn icon-btn-danger" aria-expanded={removing === m.uid} aria-label={`Remove ${m.email} and all their data`} title={m.admin ? "Revoke admin first" : "Remove member and all their data"}><Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-jh-mute">Admin and disabled take effect at the member&rsquo;s next sign-in. An editor can reword the app&rsquo;s text and emails and nothing else here; it shows the next time they open the app, and admins can do it already. Removing a member deletes their account and every document they stored. You can&rsquo;t change your own switches here; revoke admin before removing an admin.</p>
        </section>
      )}
    </div>
  );
}

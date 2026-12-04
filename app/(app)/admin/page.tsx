"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ShieldCheck, Trash2, UserRoundX } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState, Mono, SectionHeading } from "@/components/pipeline/shared";
import { ConfirmBand } from "@/components/tracker/Sheet";
import type { MemberRow } from "@/app/api/admin/members/route";

// The admin portal: every member, what they've filled in, two switches — and one irreversible
// action, removing a member with everything they stored. Reads through the Admin SDK
// (app/api/admin/members), so Firestore rules stay owner-only for everyone else.
export default function AdminPage() {
  const { user, isAdmin, loading } = useAuth();
  const router = useRouter();
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { if (!loading && !isAdmin) router.replace("/today"); }, [loading, isAdmin, router]);

  const call = useCallback(async (init?: RequestInit) => {
    if (!user) throw new Error("Sign in.");
    const token = await user.getIdToken();
    const res = await fetch("/api/admin/members", { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, "content-type": "application/json" } });
    if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
    return res.json();
  }, [user]);

  const load = useCallback(async () => {
    if (!user) return;
    setError(null);
    try { setMembers(((await call()) as { members: MemberRow[] }).members); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't load members."); setMembers((m) => m ?? []); }
  }, [user, call]);
  useEffect(() => { if (isAdmin) { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); } }, [isAdmin, load]);

  async function set(uid: string, patch: { admin?: boolean; disabled?: boolean }) {
    setBusy(uid); setError(null);
    try { await call({ method: "POST", body: JSON.stringify({ uid, ...patch }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't update."); }
    finally { setBusy(null); }
  }

  async function remove(m: MemberRow) {
    setBusy(m.uid); setError(null);
    try {
      await call({ method: "DELETE", body: JSON.stringify({ uid: m.uid }) });
      setRemoving(null);
      setNotice(`${m.email || m.uid} removed — account, Compass, tracker, contacts and messages.`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't remove the member."); }
    finally { setBusy(null); }
  }

  if (loading || !isAdmin) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  const total = members?.length ?? 0;
  const active = members?.filter((m) => m.applications > 0 || m.sections > 0).length ?? 0;
  const apps = members?.reduce((a, m) => a + m.applications, 0) ?? 0;
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "—");

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="Members" intro="Everyone with an account, what they've filled in, and who else can see this page." />

      <ol className="grid grid-cols-3 gap-2" aria-label="Totals">
        {[["Members", total], ["Active", active], ["Applications", apps]].map(([l, n]) => (
          <li key={l} className="rounded-sm px-3 py-2"><span className="font-display text-2xl font-semibold leading-none text-jh-ink tabular-nums">{n}</span><span className="section-label">{l}</span></li>
        ))}
      </ol>

      {error && (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-jh-red">
          <span>{error}</span>
          <button type="button" onClick={load} className="quiet">Try again</button>
        </p>
      )}
      {notice && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> {notice}</p>}

      {members === null ? <p className="text-jh-mute animate-pulse">Loading…</p> : members.length === 0 ? (
        <div className="card p-5"><EmptyState title={error ? "Couldn't reach the member list" : "No members yet"} body={error ? "The message above says why. Usually the service-account variable is missing where this site runs." : "Accounts appear here as people sign up."} /></div>
      ) : (
        <section className="space-y-3" aria-label="Members">
          <SectionHeading count={members.length}>Everyone</SectionHeading>
          <ol className="rows">
            {members.map((m) => {
              const self = m.uid === user?.uid;
              return (
                <li key={m.uid} className={`row grid-cols-[minmax(0,1fr)_auto] ${m.disabled ? "opacity-60" : ""}`}>
                  <div className="min-w-0">
                    <p className="truncate font-display text-[15px] font-semibold text-jh-ink">{m.name || m.email} {m.name && <span className="font-body text-sm font-normal text-jh-mute">· {m.email}</span>}</p>
                    <p className="truncate text-sm text-jh-mute">
                      joined {fmt(m.createdAt)} · seen {fmt(m.lastSignIn)} · <Mono>{m.sections}</Mono> sections · <Mono>{m.applications}</Mono> apps · <Mono>{m.contacts}</Mono> contacts · <Mono>{m.touches}</Mono> messages
                      {m.providers.includes("google.com") && " · Google"}{m.disabled && " · disabled"}{m.error && <span className="text-jh-red"> · counts unavailable</span>}
                    </p>
                    {removing === m.uid && (
                      <div className="mt-3">
                        <ConfirmBand text={`Remove ${m.email || "this member"} and everything they stored? There is no undo.`} confirmLabel="Remove member" cancelLabel="Keep" onConfirm={() => remove(m)} onCancel={() => setRemoving(null)} busy={busy === m.uid} />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 self-start">
                    {m.admin && <span className="pill-visible hidden sm:inline-flex"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> admin</span>}
                    <button type="button" onClick={() => set(m.uid, { admin: !m.admin })} disabled={busy === m.uid || self} className={`icon-btn ${m.admin ? "text-jh-ink" : ""}`} aria-pressed={m.admin} aria-label={m.admin ? `Revoke admin from ${m.email}` : `Make ${m.email} an admin`} title={m.admin ? "Revoke admin" : "Make admin"}>
                      <ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    </button>
                    <button type="button" onClick={() => set(m.uid, { disabled: !m.disabled })} disabled={busy === m.uid || self} className="icon-btn" aria-pressed={m.disabled} aria-label={m.disabled ? `Re-enable ${m.email}` : `Disable ${m.email}`} title={m.disabled ? "Re-enable" : "Disable sign-in"}>
                      <UserRoundX className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    </button>
                    <button type="button" onClick={() => setRemoving(removing === m.uid ? null : m.uid)} disabled={busy === m.uid || self || m.admin} className="icon-btn icon-btn-danger" aria-expanded={removing === m.uid} aria-label={`Remove ${m.email} and all their data`} title={m.admin ? "Revoke admin first" : "Remove member and all their data"}>
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    </button>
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

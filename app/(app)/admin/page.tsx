"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ShieldCheck, UserRoundX } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState, Mono, SectionHeading } from "@/components/pipeline/shared";
import type { MemberRow } from "@/app/api/admin/members/route";

// The admin portal: every member, what they've filled in, and two switches. Reads through the
// Admin SDK (app/api/admin/members), so Firestore rules stay owner-only for everyone else.
export default function AdminPage() {
  const { user, isAdmin, loading } = useAuth();
  const router = useRouter();
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { if (!loading && !isAdmin) router.replace("/today"); }, [loading, isAdmin, router]);

  const load = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/members", { headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(await res.text());
      setMembers(((await res.json()) as { members: MemberRow[] }).members);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't load members."); }
  }, [user]);
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin, load]);

  async function set(uid: string, patch: { admin?: boolean; disabled?: boolean }) {
    if (!user) return;
    setBusy(uid); setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/members", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ uid, ...patch }) });
      if (!res.ok) throw new Error(await res.text());
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't update."); }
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

      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}

      {members === null ? <p className="text-jh-mute animate-pulse">Loading…</p> : members.length === 0 ? (
        <div className="card p-5"><EmptyState title="No members yet" body="Accounts appear here as people sign up." /></div>
      ) : (
        <section className="space-y-3" aria-label="Members">
          <SectionHeading count={members.length}>Everyone</SectionHeading>
          <ol className="rows">
            {members.map((m) => (
              <li key={m.uid} className={`row grid-cols-[minmax(0,1fr)_auto] ${m.disabled ? "opacity-60" : ""}`}>
                <div className="min-w-0">
                  <p className="truncate font-display text-[15px] font-semibold text-jh-ink">{m.name || m.email} {m.name && <span className="font-body text-sm font-normal text-jh-mute">· {m.email}</span>}</p>
                  <p className="truncate text-sm text-jh-mute">
                    joined {fmt(m.createdAt)} · seen {fmt(m.lastSignIn)} · <Mono>{m.sections}</Mono> sections · <Mono>{m.applications}</Mono> apps · <Mono>{m.contacts}</Mono> contacts · <Mono>{m.touches}</Mono> messages
                    {m.providers.includes("google.com") && " · Google"}{m.disabled && " · disabled"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {m.admin && <span className="pill-visible hidden sm:inline-flex"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> admin</span>}
                  <button type="button" onClick={() => set(m.uid, { admin: !m.admin })} disabled={busy === m.uid || m.uid === user?.uid} className={`icon-btn ${m.admin ? "text-jh-ink" : ""}`} aria-pressed={m.admin} aria-label={m.admin ? `Revoke admin from ${m.email}` : `Make ${m.email} an admin`} title={m.admin ? "Revoke admin" : "Make admin"}>
                    <ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                  </button>
                  <button type="button" onClick={() => set(m.uid, { disabled: !m.disabled })} disabled={busy === m.uid || m.uid === user?.uid} className="icon-btn icon-btn-danger" aria-pressed={m.disabled} aria-label={m.disabled ? `Re-enable ${m.email}` : `Disable ${m.email}`} title={m.disabled ? "Re-enable" : "Disable sign-in"}>
                    <UserRoundX className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-xs text-jh-mute">Admin and disabled take effect at the member&rsquo;s next sign-in. You can&rsquo;t change your own switches here.</p>
        </section>
      )}
    </div>
  );
}

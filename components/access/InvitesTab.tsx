"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { EmptyState, SectionHeading } from "@/components/pipeline/shared";
import { STEPS } from "@/lib/access/inviteEmails";
import { INVITE_DAYS, type InviteRow, type InviteState } from "@/lib/access/invites";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;
const STATE: Record<InviteState, string> = { pending: "Waiting", used: "Joined", expired: "Expired", cancelled: "Cancelled" };
interface Made { email: string; link: string; emailError: string | null }
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function InvitesTab({ call }: { call: Call }) {
  const [invites, setInvites] = useState<InviteRow[] | null>(null);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [made, setMade] = useState<Made | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setInvites((await call<{ invites: InviteRow[] }>("/api/admin/invites")).invites); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't load invitations."); setInvites((i) => i ?? []); }
  }, [call]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function act(run: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await run(); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); }
  }
  const make = (to: string, name: string) => act(async () => {
    setMade(null); setCopied(false);
    setMade(await call<Made>("/api/admin/invites", { method: "POST", body: JSON.stringify({ email: to, firstName: name }) }));
    setEmail(""); setFirstName("");
  });
  const cancel = (i: InviteRow) => act(async () => {
    await call("/api/admin/invites", { method: "DELETE", body: JSON.stringify({ id: i.id }) });
    if (made?.email === i.email) setMade(null);
  });
  async function copy() {
    if (!made) return;
    try { await navigator.clipboard.writeText(made.link); setCopied(true); } catch { setError("Couldn't copy. Select the link and copy it yourself."); }
  }

  return (
    <div className="space-y-8">
      <form className="card space-y-3 p-6" onSubmit={(e) => { e.preventDefault(); void make(email, firstName); }}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1"><label className="label" htmlFor="invite-email">Member&rsquo;s email</label><input id="invite-email" type="email" required className="field h-11 py-0" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="sm:w-48"><label className="label" htmlFor="invite-name">First name (optional)</label><input id="invite-name" className="field h-11 py-0" autoComplete="off" maxLength={60} value={firstName} onChange={(e) => setFirstName(e.target.value)} /></div>
          <button type="submit" disabled={busy} className="btn-primary shrink-0">{busy ? "One moment…" : "Send invitation"}</button>
        </div>
        <p className="text-xs text-jh-mute">The link works once, for this email only, for {INVITE_DAYS} days. They get a welcome email now and up to {STEPS.length - 1} reminders, which stop when they join or the link stops working.</p>
        {made && (
          <div role="status" className="space-y-2 border-t border-jh-line pt-4">
            {made.emailError ? <p className="text-sm text-jh-red">The invitation for {made.email} is ready, but the email didn&rsquo;t go: {made.emailError} Copy the link and send it yourself.</p>
              : <p className="text-sm text-jh-ink">Invitation sent to <strong>{made.email}</strong>. You can also copy the link now; it isn&rsquo;t shown again.</p>}
            <div className="flex flex-col gap-3 sm:flex-row">
              <input readOnly aria-label="Invitation link" className="field h-11 py-0" value={made.link} onFocus={(e) => e.target.select()} />
              <button type="button" onClick={copy} className="btn-secondary shrink-0">{copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />} {copied ? "Copied" : "Copy link"}</button>
            </div>
          </div>
        )}
      </form>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {invites === null ? <p className="text-jh-mute animate-pulse">Loading…</p> : invites.length === 0 ? (
        <div className="card p-6"><EmptyState title="No invitations yet" body="Each link you create is listed here until it is used, cancelled or expires." /></div>
      ) : (
        <section className="space-y-3" aria-label="Invitations">
          <SectionHeading count={invites.length}>Invitations</SectionHeading>
          <ol className="rows">
            {invites.map((i) => (
              <li key={i.id} className="row grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <p className="truncate font-display text-ui font-semibold text-jh-ink">{i.email}</p>
                  <p className="truncate text-sm text-jh-mute">{STATE[i.state]}{i.state === "used" && i.usedAt ? ` ${day(i.usedAt)}` : i.state === "pending" ? ` · expires ${day(i.expiresAt)}` : ""} · created {day(i.createdAt)}</p>
                  <p className="text-sm text-jh-mute">{i.emailsSent} of {STEPS.length} emails sent{i.state === "pending" && i.nextEmailAt ? ` · next ${day(i.nextEmailAt)}` : ""}{i.remindersStopped ? " · they stopped the reminders" : ""}{i.state === "pending" && i.emailError && <span className="text-jh-red"> · {i.emailError}</span>}</p>
                </div>
                {i.state !== "used" && (
                  <div className="flex items-center gap-4 self-center">
                    <button type="button" disabled={busy} onClick={() => make(i.email, i.firstName)} className="quiet" aria-label={`Send a new link to ${i.email}`}>New link</button>
                    {i.state === "pending" && <button type="button" disabled={busy} onClick={() => cancel(i)} className="quiet" aria-label={`Cancel the invitation for ${i.email}`}>Cancel</button>}
                  </div>
                )}
              </li>
            ))}
          </ol>
          <p className="text-xs text-jh-mute">New link sends a fresh invitation: the last link stops working and the countdown starts again.</p>
        </section>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import GoogleMark from "@/components/access/GoogleMark";
import { useText } from "@/components/text/TextProvider";
import { INVITE_TEXT } from "@/lib/text/entry";

// What the invitation pages show. RegisterForm and the pages do the work; the text editor's preview draws the same cards.

export function RegisterCard({ email, password, busy, err, onEmail, onPassword, onSubmit, onGoogle }: {
  email: string; password: string; busy: boolean; err: string | null;
  onEmail: (v: string) => void; onPassword: (v: string) => void; onSubmit: (e: React.FormEvent) => void; onGoogle: () => void;
}) {
  const t = useText(INVITE_TEXT);
  return (
    <>
      <form onSubmit={onSubmit} className="card space-y-4 p-6">
        <div>
          <h1 className="text-2xl">{t("invite.title")}</h1>
          <p className="mt-1 text-sm text-jh-mute">{t("invite.intro")}</p>
        </div>
        <button type="button" onClick={onGoogle} disabled={busy} className="btn-secondary w-full"><GoogleMark /> Sign up with Google</button>
        <p className="text-center text-xs text-jh-mute">{t("invite.or")}</p>
        <div><label className="label" htmlFor="email">{t("invite.email")}</label><input id="email" className="field h-11 py-0" type="email" autoComplete="email" value={email} onChange={(e) => onEmail(e.target.value)} required /></div>
        <div><label className="label" htmlFor="password">{t("invite.password")}</label><input id="password" className="field h-11 py-0" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => onPassword(e.target.value)} required aria-describedby="password-help" /><p id="password-help" className="mt-1 text-xs text-jh-mute">At least 8 characters.</p></div>
        {err && <p role="alert" className="text-sm text-jh-red">{err}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">{t(busy ? "invite.busy" : "invite.submit")}</button>
        <p className="text-center text-sm"><Link href="/login" className="quiet">{t("invite.sign-in")}</Link></p>
      </form>
      <p className="mt-6 text-center text-xs text-jh-mute">By creating an account you agree to the <Link href="/terms" className="link text-xs">Terms of Service</Link> and <Link href="/privacy" className="link text-xs">Privacy Policy</Link>.</p>
    </>
  );
}

export function AlreadyMemberCard({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const t = useText(INVITE_TEXT);
  return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl">{t("invite.member-title")}</h1>
      <p className="text-sm text-jh-body">{t("invite.member-body", { email })}</p>
      <Link href="/today" className="btn-primary w-full">{t("invite.member-open")}</Link>
      <button type="button" onClick={onSignOut} className="btn-secondary w-full">{t("invite.member-sign-out")}</button>
    </div>
  );
}

/** `problem`: why, in the server's words. */
export function DeadInviteCard({ problem }: { problem: string }) {
  const t = useText(INVITE_TEXT);
  return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl">{t("invite.dead-title")}</h1>
      <p className="text-sm text-jh-body">{problem}</p>
      <Link href="/login" className="btn-secondary w-full">{t("invite.dead-sign-in")}</Link>
    </div>
  );
}

export function StopRemindersCard({ id, done }: { id: string; done: boolean }) {
  const t = useText(INVITE_TEXT);
  return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl">{t(done ? "invite.stopped-title" : "invite.stop-title")}</h1>
      <p className="text-sm text-jh-body">{t(done ? "invite.stopped-body" : "invite.stop-body")}</p>
      {!done && <form method="post" action={`/api/invite/stop?page=1&id=${encodeURIComponent(id)}`}><button type="submit" className="btn-primary w-full">{t("invite.stop-submit")}</button></form>}
    </div>
  );
}

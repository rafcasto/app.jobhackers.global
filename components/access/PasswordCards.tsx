"use client";

import Link from "next/link";
import { useText } from "@/components/text/TextProvider";
import { MIN_PASSWORD } from "@/lib/access/passwordReset";
import { PASSWORD_TEXT } from "@/lib/text/entry";

// What the new-password page shows. ResetPasswordForm does the work; the text editor's preview draws the same cards.

export function CheckingCard() {
  const t = useText(PASSWORD_TEXT);
  return <div className="card p-6 text-sm text-jh-mute" role="status">{t("password.checking")}</div>;
}

export function CheckFailedCard({ onRetry }: { onRetry: () => void }) {
  const t = useText(PASSWORD_TEXT);
  return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl">{t("password.failed-title")}</h1>
      <p className="text-sm text-jh-body">{t("password.failed-body")}</p>
      <button type="button" onClick={onRetry} className="btn-primary w-full">{t("password.failed-retry")}</button>
    </div>
  );
}

export function DeadLinkCard() {
  const t = useText(PASSWORD_TEXT);
  return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl">{t("password.dead-title")}</h1>
      <p className="text-sm text-jh-body">{`Reset links work once and expire after an hour. ${t("password.dead-help")}`}</p>
      <Link href="/login?reset=1" className="btn-primary w-full">{t("password.dead-again")}</Link>
      <p className="text-center text-sm"><Link href="/login" className="quiet">{t("password.dead-back")}</Link></p>
    </div>
  );
}

export function NewPasswordCard({ email, password, show, busy, err, onPassword, onShow, onSubmit }: {
  email: string; password: string; show: boolean; busy: boolean; err: string | null;
  onPassword: (v: string) => void; onShow: () => void; onSubmit: (e: React.FormEvent) => void;
}) {
  const t = useText(PASSWORD_TEXT);
  return (
    <form onSubmit={onSubmit} className="card space-y-4 p-6">
      <div>
        <h1 className="text-2xl">{t("password.title")}</h1>
        <p className="mt-1 break-words text-sm text-jh-mute">{t("password.for", { email })}</p>
      </div>
      {/* So a password manager updates the right account. */}
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <div>
        <div className="flex items-baseline justify-between">
          <label className="label" htmlFor="password">{t("password.label")}</label>
          <button type="button" className="quiet text-xs" aria-pressed={show} aria-label="Show password" onClick={onShow}>{t(show ? "password.hide" : "password.show")}</button>
        </div>
        <input id="password" className="field h-11 py-0" type={show ? "text" : "password"} autoComplete="new-password" minLength={MIN_PASSWORD} value={password} onChange={(e) => onPassword(e.target.value)} required autoFocus aria-describedby="password-help" />
        <p id="password-help" className="mt-1 text-xs text-jh-mute">At least {MIN_PASSWORD} characters.</p>
      </div>
      {err && <p role="alert" className="text-sm text-jh-red">{err}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full">{t(busy ? "password.busy" : "password.submit")}</button>
    </form>
  );
}

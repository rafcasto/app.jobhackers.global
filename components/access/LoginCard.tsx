"use client";

import Image from "next/image";
import Link from "next/link";
import GoogleMark from "@/components/access/GoogleMark";
import { useText } from "@/components/text/TextProvider";
import { LOGIN_TEXT } from "@/lib/text/login";

export type LoginMode = "signin" | "reset";

// What the sign-in page shows. app/login/page.tsx does the signing in; the text editor's preview draws the same card.
export default function LoginCard({ mode, sent, busy, notice, email, password, onEmail, onPassword, onSubmit, onGoogle, onMode, onAgain }: {
  mode: LoginMode; sent: boolean; busy: boolean; notice: string | null; email: string; password: string;
  onEmail: (v: string) => void; onPassword: (v: string) => void; onSubmit: (e: React.FormEvent) => void;
  onGoogle: () => void; onMode: (mode: LoginMode) => void; onAgain: () => void;
}) {
  const t = useText(LOGIN_TEXT);
  return (
    <div className="w-full max-w-sm">
      <div className="mb-7 flex flex-col items-center">
        <Image src="/logo-jobhackers.png" alt="JobHackers" width={150} height={40} className="mb-4" priority />
        <p className="text-sm text-jh-mute">{t("login.tagline")}</p>
      </div>

      <form onSubmit={onSubmit} className="card space-y-4 p-6">
        <div>
          <h1 className="text-2xl">{t(mode === "signin" ? "login.title" : "login.reset-title")}</h1>
          {mode === "reset" && <p className="mt-1 text-sm text-jh-mute">{t("login.reset-intro")}</p>}
        </div>
        {sent ? (
          <div className="space-y-3 text-sm">
            <p role="status" className="break-words text-rb-green-dark">{t("login.sent", { email: email.trim() })}</p>
            <p className="text-jh-mute">{t("login.sent-help")} <button type="button" className="link" onClick={onAgain}>{t("login.sent-again")}</button>.</p>
          </div>
        ) : (
          <>
            <div><label className="label" htmlFor="email">{t("login.email")}</label><input id="email" className="field h-11 py-0" type="email" autoComplete="email" value={email} onChange={(e) => onEmail(e.target.value)} required /></div>
            {mode !== "reset" && <div><label className="label" htmlFor="password">{t("login.password")}</label><input id="password" className="field h-11 py-0" type="password" autoComplete="current-password" value={password} onChange={(e) => onPassword(e.target.value)} required /></div>}
            {notice && <p role="alert" className="text-sm text-jh-red">{notice}</p>}
            <button type="submit" disabled={busy} className="btn-primary w-full">{t(busy ? "login.busy" : mode === "signin" ? "login.submit" : "login.reset-submit")}</button>
            {mode !== "reset" && (
              <>
                <p className="text-center text-xs text-jh-mute">{t("login.or")}</p>
                <button type="button" onClick={onGoogle} disabled={busy} className="btn-secondary w-full"><GoogleMark /> Continue with Google</button>
              </>
            )}
          </>
        )}
        <div className="flex items-center justify-between pt-1 text-sm">
          {mode === "signin" ? <button type="button" className="quiet" onClick={() => onMode("reset")}>{t("login.forgot")}</button>
            : <button type="button" className="quiet" onClick={() => onMode("signin")}>{t("login.reset-back")}</button>}
        </div>
      </form>
      <p className="mt-6 text-center text-sm text-jh-mute">{t("login.footer")}</p>
      <p className="mt-3 text-center text-xs text-jh-mute">
        <Link href="/privacy" className="link text-xs">Privacy</Link> · <Link href="/terms" className="link text-xs">Terms</Link>
      </p>
    </div>
  );
}

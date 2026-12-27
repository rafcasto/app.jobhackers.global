"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { confirmPasswordReset, signInWithEmailAndPassword, verifyPasswordResetCode } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { cleanAuthError } from "@/lib/access/client";
import { MIN_PASSWORD } from "@/lib/access/passwordReset";

type Check = { state: "checking" } | { state: "ready"; email: string } | { state: "dead" } | { state: "failed" };
const codeOf = (e: unknown) => (e as { code?: string }).code ?? "";
/** The link is spent, too old, or never was one: only a new email helps. */
const DEAD = ["auth/expired-action-code", "auth/invalid-action-code", "auth/user-disabled", "auth/user-not-found"];

/** Choose a new password with the code from the email, then go straight in. */
export default function ResetPasswordForm({ code }: { code: string }) {
  const router = useRouter();
  const [check, setCheck] = useState<Check>(code ? { state: "checking" } : { state: "dead" });
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Checking a code doesn't spend it.
  useEffect(() => {
    if (!code) return;
    let on = true;
    verifyPasswordResetCode(auth, code)
      .then((email) => { if (on) setCheck({ state: "ready", email }); })
      .catch((e) => { if (on) setCheck({ state: DEAD.includes(codeOf(e)) ? "dead" : "failed" }); });
    return () => { on = false; };
  }, [code]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (check.state !== "ready") return;
    setBusy(true); setErr(null);
    try { await confirmPasswordReset(auth, code, password); }
    catch (e) {
      if (DEAD.includes(codeOf(e))) setCheck({ state: "dead" }); else setErr(cleanAuthError(e));
      setBusy(false); return;
    }
    // The password is changed. If signing in fails, the sign-in page takes it from here; it also checks membership.
    await signInWithEmailAndPassword(auth, check.email, password).catch(() => null);
    router.replace("/login");
  }

  if (check.state === "checking") return <div className="card p-6 text-sm text-jh-mute" role="status">Checking your link…</div>;
  if (check.state === "failed") return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl">We couldn&rsquo;t check your link</h1>
      <p className="text-sm text-jh-body">Check your connection and try again. Your link hasn&rsquo;t been used.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn-primary w-full">Try again</button>
    </div>
  );
  if (check.state === "dead") return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl">This link can&rsquo;t be used</h1>
      <p className="text-sm text-jh-body">Reset links work once and expire after an hour. If you asked for more than one, open the newest email.</p>
      <Link href="/login?reset=1" className="btn-primary w-full">Send me a new link</Link>
      <p className="text-center text-sm"><Link href="/login" className="quiet">Back to sign in</Link></p>
    </div>
  );
  return (
    <form onSubmit={submit} className="card space-y-4 p-6">
      <div>
        <h1 className="text-2xl">Choose a new password</h1>
        <p className="mt-1 break-words text-sm text-jh-mute">For {check.email}</p>
      </div>
      {/* So a password manager updates the right account. */}
      <input type="email" name="email" autoComplete="username" value={check.email} readOnly hidden />
      <div>
        <div className="flex items-baseline justify-between">
          <label className="label" htmlFor="password">New password</label>
          <button type="button" className="quiet text-xs" aria-pressed={show} aria-label="Show password" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
        </div>
        <input id="password" className="field h-11 py-0" type={show ? "text" : "password"} autoComplete="new-password" minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus aria-describedby="password-help" />
        <p id="password-help" className="mt-1 text-xs text-jh-mute">At least {MIN_PASSWORD} characters.</p>
      </div>
      {err && <p role="alert" className="text-sm text-jh-red">{err}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? "One moment…" : "Save and sign in"}</button>
    </form>
  );
}

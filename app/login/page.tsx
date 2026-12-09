"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { createUserWithEmailAndPassword, getRedirectResult, GoogleAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, type UserCredential } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { useAuth } from "@/components/AuthProvider";
import { safeNextPath } from "@/lib/nextPath";

type Mode = "signin" | "signup" | "reset";

/** Where to land after signing in: the page that sent us here (the extension's connect page), else Today. */
const landing = () => safeNextPath(new URLSearchParams(window.location.search).get("next"));

export default function LoginPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => { if (!loading && user) router.replace(landing()); }, [user, loading, router]);
  // Coming back from a Google redirect (the popup was blocked): finish the sign-in and write the profile.
  useEffect(() => { getRedirectResult(auth).then((cred) => { if (cred) return afterGoogle(cred); }).catch((e) => setErr(clean(e instanceof Error ? e.message : "Google sign-in didn't complete."))); // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, on return from the redirect
  }, []);
  if (loading || user) return <div className="min-h-screen grid place-items-center bg-jh-paper text-jh-mute"><span className="animate-pulse font-display font-semibold">Opening…</span></div>;

  const clean = (m: string) => m.replace(/^Firebase:\s*/i, "").replace(/\s*\(auth\/[^)]+\)\.?$/, "").trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      if (mode === "reset") { await sendPasswordResetEmail(auth, email); setSent(true); setBusy(false); return; }
      if (mode === "signin") await signInWithEmailAndPassword(auth, email, password);
      else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(db, "users", cred.user.uid), { email, createdAt: Date.now() }, { merge: true });
      }
      router.replace(landing());
    } catch (e) { setErr(clean(e instanceof Error ? e.message : "Something went wrong.")); setBusy(false); }
  }

  async function afterGoogle(cred: UserCredential) {
    const [firstName = "", ...rest] = (cred.user.displayName ?? "").split(" ");
    await setDoc(doc(db, "users", cred.user.uid), { email: cred.user.email ?? "", firstName, lastName: rest.join(" "), createdAt: Date.now() }, { merge: true });
    router.replace(landing());
  }

  // Google works for both sign-in and sign-up: a first-time Google account is created on the spot.
  async function google() {
    setBusy(true); setErr(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await afterGoogle(await signInWithPopup(auth, provider));
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") { await signInWithRedirect(auth, provider); return; }
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") { setBusy(false); return; }
      if (code === "auth/unauthorized-domain") { setErr(`This address (${window.location.hostname}) isn't authorised for Google sign-in yet — add it under Firebase → Authentication → Settings → Authorized domains.`); setBusy(false); return; }
      setErr(clean(e instanceof Error ? e.message : "Something went wrong.")); setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-jh-paper px-4">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center">
          <Image src="/logo-jobhackers.png" alt="JobHackers" width={150} height={40} className="mb-4" priority />
          <p className="text-sm text-jh-mute">Apply better to fewer.</p>
        </div>

        <form onSubmit={submit} className="card space-y-4 p-6">
          <div>
            <h1 className="text-2xl">{mode === "signin" ? "Sign in" : mode === "signup" ? "Create your account" : "Reset your password"}</h1>
            {mode === "reset" && <p className="mt-1 text-sm text-jh-mute">We&rsquo;ll email you a link.</p>}
          </div>
          {sent ? <p role="status" className="text-sm text-rb-green-dark">If that address has an account, the link is on its way.</p> : (
            <>
              <div><label className="label" htmlFor="email">Email</label><input id="email" className="field h-11 py-0" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              {mode !== "reset" && <div><label className="label" htmlFor="password">Password</label><input id="password" className="field h-11 py-0" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>}
              {err && <p role="alert" className="text-sm text-jh-red">{err}</p>}
              <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send the link"}</button>
              {mode !== "reset" && (
                <>
                  <p className="text-center text-xs text-jh-mute">or</p>
                  <button type="button" onClick={google} disabled={busy} className="btn-secondary w-full"><GoogleMark /> {mode === "signup" ? "Sign up with Google" : "Continue with Google"}</button>
                </>
              )}
            </>
          )}
          <div className="flex items-center justify-between pt-1 text-sm">
            {mode === "signin" ? <>
              <button type="button" className="quiet" onClick={() => { setMode("reset"); setErr(null); }}>Forgot password?</button>
              <button type="button" className="quiet" onClick={() => { setMode("signup"); setErr(null); }}>Create an account</button>
            </> : <button type="button" className="quiet" onClick={() => { setMode("signin"); setErr(null); setSent(false); }}>← Back to sign in</button>}
          </div>
        </form>
        <p className="mt-6 text-center text-xs text-jh-mute">
          {mode === "signup" ? <>By creating an account you agree to the <Link href="/terms" className="link text-xs">Terms of Service</Link> and <Link href="/privacy" className="link text-xs">Privacy Policy</Link>.</>
            : <><Link href="/privacy" className="link text-xs">Privacy</Link> · <Link href="/terms" className="link text-xs">Terms</Link></>}
        </p>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M21.6 12.23c0-.68-.06-1.36-.19-2.02H12v3.83h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.89-1.74 2.98-4.3 2.98-7.33Z" />
      <path fill="currentColor" opacity=".75" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.23-2.5c-.9.6-2.04.95-3.39.95-2.6 0-4.81-1.76-5.6-4.12H3.07v2.58A10 10 0 0 0 12 22Z" />
      <path fill="currentColor" opacity=".55" d="M6.4 13.9A6 6 0 0 1 6.08 12c0-.66.11-1.3.32-1.9V7.52H3.07A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.48L6.4 13.9Z" />
      <path fill="currentColor" opacity=".9" d="M12 5.98c1.47 0 2.78.5 3.82 1.5l2.86-2.86C16.95 3.01 14.7 2 12 2a10 10 0 0 0-8.93 5.52L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98Z" />
    </svg>
  );
}

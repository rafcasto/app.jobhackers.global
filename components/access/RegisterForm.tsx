"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getAdditionalUserInfo, getRedirectResult, GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, type UserCredential } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useAuth } from "@/components/AuthProvider";
import GoogleMark from "@/components/access/GoogleMark";
import { cleanAuthError, membershipOf, turnAway } from "@/lib/access/client";

/** Create an account from an invitation, with Google or a password. The server checks that the email is the invited one. */
export default function RegisterForm({ token }: { token: string }) {
  const router = useRouter();
  const { user, isMember, loading, refreshAccess, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Back from a Google redirect (the popup was blocked): finish.
  useEffect(() => { getRedirectResult(auth).then((cred) => { if (cred) { setBusy(true); return joinWithGoogle(cred); } }).catch((e) => { setErr(cleanAuthError(e)); setBusy(false); }); // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, on return from the redirect
  }, []);

  async function accept(body: Record<string, string>, idToken?: string) {
    const res = await fetch("/api/invite/accept", { method: "POST", headers: { "content-type": "application/json", ...(idToken ? { authorization: `Bearer ${idToken}` } : {}) }, body: JSON.stringify({ token, ...body }) });
    if (!res.ok) throw new Error((await res.text()) || "Couldn't create your account. Try again.");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await accept({ email, password });
      await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace("/today");
    } catch (e) { setErr(cleanAuthError(e)); setBusy(false); }
  }

  async function joinWithGoogle(cred: UserCredential) {
    try { await accept({}, await cred.user.getIdToken()); }
    catch (e) {
      // Someone who is already a member stays signed in; anyone else leaves no account behind.
      if ((await membershipOf(cred.user)).isMember) { router.replace("/today"); return; }
      await turnAway(cred.user, getAdditionalUserInfo(cred)?.isNewUser === true);
      throw e;
    }
    await refreshAccess();
    router.replace("/today");
  }

  async function google() {
    setBusy(true); setErr(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try { await joinWithGoogle(await signInWithPopup(auth, provider)); }
    catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") { await signInWithRedirect(auth, provider); return; }
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") setErr(cleanAuthError(e));
      setBusy(false);
    }
  }

  if (!busy && !loading && user && isMember) {
    return (
      <div className="card space-y-4 p-6">
        <h1 className="text-2xl">You&rsquo;re already signed in</h1>
        <p className="text-sm text-jh-body">You&rsquo;re using {user.email}. To use this invitation for someone else, sign out first.</p>
        <Link href="/today" className="btn-primary w-full">Open JobHackers</Link>
        <button type="button" onClick={() => void signOut()} className="btn-secondary w-full">Sign out</button>
      </div>
    );
  }
  return (
    <>
      <form onSubmit={submit} className="card space-y-4 p-6">
        <div>
          <h1 className="text-2xl">Create your account</h1>
          <p className="mt-1 text-sm text-jh-mute">You&rsquo;ve been invited to JobHackers. Use the email address you were invited with.</p>
        </div>
        <button type="button" onClick={google} disabled={busy} className="btn-secondary w-full"><GoogleMark /> Sign up with Google</button>
        <p className="text-center text-xs text-jh-mute">or</p>
        <div><label className="label" htmlFor="email">Email</label><input id="email" className="field h-11 py-0" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div><label className="label" htmlFor="password">Choose a password</label><input id="password" className="field h-11 py-0" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required aria-describedby="password-help" /><p id="password-help" className="mt-1 text-xs text-jh-mute">At least 8 characters.</p></div>
        {err && <p role="alert" className="text-sm text-jh-red">{err}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? "One moment…" : "Create account"}</button>
        <p className="text-center text-sm"><Link href="/login" className="quiet">Already have an account? Sign in</Link></p>
      </form>
      <p className="mt-6 text-center text-xs text-jh-mute">By creating an account you agree to the <Link href="/terms" className="link text-xs">Terms of Service</Link> and <Link href="/privacy" className="link text-xs">Privacy Policy</Link>.</p>
    </>
  );
}

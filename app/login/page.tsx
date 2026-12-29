"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getAdditionalUserInfo, getRedirectResult, GoogleAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, type UserCredential } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useAuth } from "@/components/AuthProvider";
import LoginCard, { type LoginMode } from "@/components/access/LoginCard";
import { cleanAuthError as clean, membershipOf, turnAway } from "@/lib/access/client";
import { MEMBERS_ONLY } from "@/lib/access/invites";
import { safeNextPath } from "@/lib/nextPath";

/** Where to land after signing in: the page that sent us here (the extension's connect page), else Today. */
const landing = () => safeNextPath(new URLSearchParams(window.location.search).get("next"));

// Sign-in only. Accounts are made from an invitation link (app/invite/[token]).
export default function LoginPage() {
  const router = useRouter();
  const { user, loading, isMember } = useAuth();
  // ?reset=1: sent here by a reset link that no longer works. Read on the client only; until then the page shows "Opening…".
  const [mode, setMode] = useState<LoginMode>(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("reset") ? "reset" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => { if (!loading && user && isMember) router.replace(landing()); }, [user, loading, isMember, router]);
  // Coming back from a Google redirect (the popup was blocked): finish the sign-in.
  useEffect(() => { getRedirectResult(auth).then((cred) => { if (cred) return admit(cred); }).catch((e) => setErr(clean(e, "Google sign-in didn't complete."))); // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, on return from the redirect
  }, []);
  if (loading || (user && isMember)) return <div className="min-h-screen grid place-items-center bg-jh-paper text-jh-mute"><span className="animate-pulse font-display font-semibold">Opening…</span></div>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      if (mode === "reset") { await requestReset(); setSent(true); setBusy(false); return; }
      await admit(await signInWithEmailAndPassword(auth, email, password));
    } catch (e) { setErr(clean(e)); setBusy(false); }
  }

  /** Our own email. Where the site can't send one (503), Firebase sends its plain one. */
  async function requestReset() {
    const res = await fetch("/api/password-reset", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
    if (res.status === 503) await sendPasswordResetEmail(auth, email.trim());
    else if (!res.ok) throw new Error(res.status === 400 ? await res.text() : "Couldn't send the link. Try again.");
  }

  /** Members go in. Firebase makes an account for any Google user, so one that wasn't invited is taken out again. */
  async function admit(cred: UserCredential) {
    if ((await membershipOf(cred.user)).isMember) { router.replace(landing()); return; }
    await turnAway(cred.user, getAdditionalUserInfo(cred)?.isNewUser === true);
    setErr(MEMBERS_ONLY); setBusy(false);
  }

  async function google() {
    setBusy(true); setErr(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await admit(await signInWithPopup(auth, provider));
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") { await signInWithRedirect(auth, provider); return; }
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") { setBusy(false); return; }
      if (code === "auth/unauthorized-domain") { setErr(`This address (${window.location.hostname}) isn't authorised for Google sign-in yet — add it under Firebase → Authentication → Settings → Authorized domains.`); setBusy(false); return; }
      setErr(clean(e)); setBusy(false);
    }
  }

  const notice = err ?? (user && !busy ? MEMBERS_ONLY : null);
  return (
    <div className="min-h-screen grid place-items-center bg-jh-paper px-4">
      <LoginCard mode={mode} sent={sent} busy={busy} notice={notice} email={email} password={password} onEmail={setEmail} onPassword={setPassword}
        onSubmit={submit} onGoogle={google} onAgain={() => setSent(false)}
        onMode={(next) => { setMode(next); setErr(null); if (next === "signin") setSent(false); }} />
    </div>
  );
}

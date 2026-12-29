"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getAdditionalUserInfo, getRedirectResult, GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, type UserCredential } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useAuth } from "@/components/AuthProvider";
import { AlreadyMemberCard, RegisterCard } from "@/components/access/InviteCards";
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

  if (!busy && !loading && user && isMember) return <AlreadyMemberCard email={user.email ?? ""} onSignOut={() => void signOut()} />;
  return <RegisterCard email={email} password={password} busy={busy} err={err} onEmail={setEmail} onPassword={setPassword} onSubmit={submit} onGoogle={google} />;
}

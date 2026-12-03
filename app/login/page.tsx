"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { useAuth } from "@/components/AuthProvider";

type Mode = "signin" | "signup" | "reset";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => { if (!loading && user) router.replace("/today"); }, [user, loading, router]);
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
      router.replace("/today");
    } catch (e) { setErr(clean(e instanceof Error ? e.message : "Something went wrong.")); setBusy(false); }
  }

  async function google() {
    setBusy(true); setErr(null);
    try {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      await setDoc(doc(db, "users", cred.user.uid), { email: cred.user.email ?? "", firstName: cred.user.displayName?.split(" ")[0] ?? "", createdAt: Date.now() }, { merge: true });
      router.replace("/today");
    } catch (e) { setErr(clean(e instanceof Error ? e.message : "Something went wrong.")); setBusy(false); }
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
              {mode !== "reset" && <button type="button" onClick={google} disabled={busy} className="btn-secondary w-full">Continue with Google</button>}
            </>
          )}
          <div className="flex items-center justify-between pt-1 text-sm">
            {mode === "signin" ? <>
              <button type="button" className="quiet" onClick={() => { setMode("reset"); setErr(null); }}>Forgot password?</button>
              <button type="button" className="quiet" onClick={() => { setMode("signup"); setErr(null); }}>Create an account</button>
            </> : <button type="button" className="quiet" onClick={() => { setMode("signin"); setErr(null); setSent(false); }}>← Back to sign in</button>}
          </div>
        </form>
      </div>
    </div>
  );
}

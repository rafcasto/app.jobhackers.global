"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmPasswordReset, signInWithEmailAndPassword, verifyPasswordResetCode } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { CheckFailedCard, CheckingCard, DeadLinkCard, NewPasswordCard } from "@/components/access/PasswordCards";
import { cleanAuthError } from "@/lib/access/client";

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

  if (check.state === "checking") return <CheckingCard />;
  if (check.state === "failed") return <CheckFailedCard onRetry={() => window.location.reload()} />;
  if (check.state === "dead") return <DeadLinkCard />;
  return <NewPasswordCard email={check.email} password={password} show={show} busy={busy} err={err} onPassword={setPassword} onShow={() => setShow(!show)} onSubmit={submit} />;
}

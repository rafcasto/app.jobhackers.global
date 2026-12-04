"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Check, Puzzle } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { CONNECT_MESSAGE_TYPE, CONTRACT_VERSION, STATE_RE, type ConnectMessage, type TokenRequest, type TokenResponse } from "@/lib/extension/contract";

// Opened by the extension in a normal tab (so Google sign-in works as it always does). The member sees who they are
// signed in as and says yes once; the token goes to the extension through this window, never through a URL.
export default function ConnectExtensionPage() {
  // useSearchParams reads the address bar on the client; the Suspense boundary is what Next asks for around it.
  return <Suspense fallback={null}><Connect /></Suspense>;
}

function Connect() {
  const { user, signOut } = useAuth();
  const q = useSearchParams();
  const params = { state: q.get("state") ?? "", browser: q.get("browser") ?? "", version: q.get("version") ?? "" };
  const [phase, setPhase] = useState<"ask" | "busy" | "done" | "error">("ask");
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    if (!user) return;
    setPhase("busy"); setError(null);
    try {
      const token = await user.getIdToken();
      const body: TokenRequest = { state: params.state, client: { browser: params.browser, version: params.version, userAgent: navigator.userAgent } };
      const res = await fetch("/api/extension/token", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.text()) || `The server answered ${res.status}.`);
      const t = (await res.json()) as TokenResponse;
      const msg: ConnectMessage = { type: CONNECT_MESSAGE_TYPE, v: CONTRACT_VERSION, state: t.state, customToken: t.customToken, uid: t.uid, email: t.email };
      window.postMessage(msg, window.location.origin);
      setPhase("done");
    } catch (e) { setError(e instanceof Error ? e.message : "The connection didn't complete."); setPhase("error"); }
  }

  const validState = STATE_RE.test(params.state);
  const browserLabel = params.browser ? `${params.browser}${params.version ? ` ${params.version}` : ""}` : "your browser";

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="JobHacking" title="Connect the extension" intro="The JobHackers extension reads the careers page you're on and puts roles in your inbox. It acts as you, so it needs your say-so once." />
      {!validState ? (
        <div className="card space-y-3 p-5">
          <p className="font-display text-[15px] font-semibold text-jh-ink">Open this page from the extension</p>
          <p className="text-sm text-jh-mute">The extension opens it with a one-time code so it can tell the answer is for it. Click the JobHackers icon in {browserLabel} and choose <em>Connect</em>.</p>
          <Link href="/settings" className="link text-sm">Back to Settings</Link>
        </div>
      ) : phase === "done" ? (
        <div className="card space-y-3 p-5" role="status">
          <p className="flex items-center gap-2 font-display text-[15px] font-semibold text-jh-ink"><Check className="h-4 w-4 text-rb-green-dark" strokeWidth={1.5} aria-hidden /> Connected</p>
          <p className="text-sm text-jh-mute">The extension in {browserLabel} is signed in as <span className="text-jh-ink">{user?.email}</span>. You can close this tab.</p>
        </div>
      ) : (
        <div className="card space-y-4 p-5">
          <p className="flex items-center gap-2 font-display text-[15px] font-semibold text-jh-ink"><Puzzle className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden /> Connect the extension in {browserLabel} to this account?</p>
          <p className="text-sm text-jh-mute">Signed in as <span className="text-jh-ink">{user?.email}</span>. The extension will be able to read the pages you capture and add roles to your tracker — nothing else, and only when you click it.</p>
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={connect} disabled={phase === "busy"} className="btn-primary">{phase === "busy" ? "Connecting…" : "Connect"}</button>
            <button type="button" onClick={() => signOut()} className="btn-ghost">Not you? Sign out</button>
          </div>
        </div>
      )}
    </div>
  );
}

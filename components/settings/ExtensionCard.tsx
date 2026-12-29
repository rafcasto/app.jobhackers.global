"use client";

import { useState } from "react";
import Link from "next/link";
import { Puzzle } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { isConnected, type ExtensionConnection } from "@/lib/extension/contract";
import { useText } from "@/components/text/TextProvider";
import { SETTINGS_TEXT } from "@/lib/text/settings";

// Settings › Browser extension: is it connected, from where, since when — and the one switch that cuts it off.
// Not connected: where to get it and the two clicks to connect. The store links are filled in when the listings go live.

export const STORE_LINKS = {
  chrome: process.env.NEXT_PUBLIC_EXT_CHROME_URL ?? "",
  firefox: process.env.NEXT_PUBLIC_EXT_FIREFOX_URL ?? "",
};

const BROWSER_LABEL: Record<string, string> = { chrome: "Chrome", edge: "Edge", brave: "Brave", arc: "Arc", opera: "Opera", firefox: "Firefox" };
const fmt = (ms: number | undefined) => (ms ? new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");

export default function ExtensionCard() {
  const tx = useText(SETTINGS_TEXT);
  const { user } = useAuth();
  const uid = user?.uid;
  const { data: conn } = useLiveDoc<ExtensionConnection>(uid ? paths.extensionConnection(uid) : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connected = isConnected(conn);

  async function disconnect() {
    if (!user) return;
    setBusy(true); setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/extension/disconnect", { method: "POST", headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error((await res.text()) || `The server answered ${res.status}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't disconnect."); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-3" aria-labelledby="s-ext">
      <h2 id="s-ext" className="text-lg">{tx("settings.extension.browser-extension")}</h2>
      <p className="max-w-prose text-sm text-jh-mute">{tx("settings.extension.on-any-careers-page-or-posting")}</p>
      <div className="card space-y-4 p-6">
        {connected ? (
          <>
            <p className="flex items-center gap-2 font-display text-ui font-semibold text-jh-ink"><Puzzle className="h-4 w-4 text-rb-green-dark" strokeWidth={1.5} aria-hidden />{" "}{tx("settings.extension.connected")}</p>
            <p className="text-sm text-jh-mute">
              {BROWSER_LABEL[conn?.browser ?? ""] ?? tx("settings.extension.your-browser")}{conn?.version ? ` · v${conn.version}` : ""}{" "}{tx("settings.extension.connected-2", { date: fmt(conn?.connectedAt) })}{conn?.lastSeenAt ? ` ${tx("settings.extension.last-used", { date: fmt(conn.lastSeenAt) })}` : ""}
            </p>
            {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={disconnect} disabled={busy} className="btn-secondary">{busy ? tx("settings.extension.disconnecting") : tx("settings.extension.disconnect")}</button>
              <span className="text-xs text-jh-mute">Signs the extension out of your account. Your own session here stays.</span>
            </div>
          </>
        ) : (
          <>
            <p className="flex items-center gap-2 font-display text-ui font-semibold text-jh-ink"><Puzzle className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden /> {conn?.revokedAt ? tx("settings.extension.disconnected") : tx("settings.extension.not-connected")}</p>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-jh-body">
              <li>{tx("settings.extension.install-it")}{STORE_LINKS.chrome || STORE_LINKS.firefox ? <>: {STORE_LINKS.chrome && <a href={STORE_LINKS.chrome} target="_blank" rel="noopener noreferrer" className="link">Chrome, Edge, Brave, Arc</a>}{STORE_LINKS.chrome && STORE_LINKS.firefox && " · "}{STORE_LINKS.firefox && <a href={STORE_LINKS.firefox} target="_blank" rel="noopener noreferrer" className="link">Firefox</a>}</> : ` ${tx("settings.extension.the-store-listing-is-on-its")}`}.</li>
              <li>{tx("settings.extension.click-the-jobhackers-icon-in-the")}{" "}<em>{tx("settings.extension.connect")}</em>{tx("settings.extension.a-tab-opens-here-say-yes")}</li>
              <li>{tx("settings.extension.open-any-careers-page-or-posting")}</li>
            </ol>
            <p className="text-xs text-jh-mute">It reads a page only when you click it, talks only to JobHackers, and keeps nothing itself. <Link href="/extension/privacy" className="link">What it does and doesn&rsquo;t do</Link>.</p>
          </>
        )}
      </div>
    </section>
  );
}

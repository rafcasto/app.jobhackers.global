"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import type { Profile, ScanSchedule } from "@/lib/pipeline/types";

const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

// career-ops' Scheduled scans (web /scheduled-scans), on the server: once a day, at the hour you choose, your portals
// are scanned — the same scan Explore runs — whether or not a browser is open. With automatic triage the new roles go
// through triage into your inbox; with manual triage they wait in Explore, unscored. Off by default.
export default function ScheduledScansView() {
  const { user } = useAuth();
  const { data: profile } = useLiveDoc<Profile>(user ? paths.profile(user.uid) : null);
  const s = profile?.scanSchedule ?? null;
  const [draft, setDraft] = useState<{ enabled: boolean; hour: number } | null>(null);
  const cur = draft ?? { enabled: !!s?.enabled, hour: s?.hour ?? 7 };
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!user) return;
    setBusy(true); setError(null);
    try {
      const next: Partial<ScanSchedule> = { enabled: cur.enabled, hour: cur.hour, tz: browserTz() };
      await mergeDoc(paths.profile(user.uid), { scanSchedule: next });
      setDraft(null); setSaved(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Find jobs" title="Schedule" intro="A daily scan of your portals on the server — no browser needs to be open. Off by default." />
      <section className="card space-y-4 p-6" aria-label="Daily scan">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1" checked={cur.enabled} onChange={(e) => { setDraft({ ...cur, enabled: e.target.checked }); setSaved(false); }} />
          <span><span className="font-semibold text-jh-ink">Scan my portals every day</span><span className="block text-xs text-jh-mute">Your tracked companies and job boards, read the way the scan reads them. The result opens in Find jobs.</span></span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <label className="label mb-0" htmlFor="ss-hour">At</label>
          <select id="ss-hour" className="field h-9 w-auto py-0" value={cur.hour} disabled={!cur.enabled} onChange={(e) => { setDraft({ ...cur, hour: Number(e.target.value) }); setSaved(false); }}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
          <span className="text-sm text-jh-mute">your time ({s?.tz ?? browserTz()})</span>
        </div>
        <p className="text-sm text-jh-mute">
          Quick score is <span className="text-jh-ink">{profile?.triageMode === "manual" ? "manual" : "automatic"}</span>: {profile?.triageMode === "manual" ? "new roles wait in Find jobs, unscored, until you pick some." : "new roles get a quick score and go into your inbox — one small AI call each, up to 60 a day."} <Link href="/settings" className="link text-sm">Change in Settings</Link>
        </p>
        <div className="flex items-center gap-3">
          <button type="button" onClick={save} disabled={busy || !draft} className="btn-primary btn-sm">{busy ? "Saving…" : "Save"}</button>
          {saved && !draft && <span className="flex items-center gap-1 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Saved</span>}
        </div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </section>
      <section className="space-y-2" aria-label="Last run">
        <p className="section-label">Last run</p>
        {s?.lastRunAt ? <p className="text-sm text-jh-body">{new Date(s.lastRunAt).toLocaleString()} — {s.lastResult} <Link href="/explore" className="link text-sm">Open Find jobs</Link></p> : <p className="text-sm text-jh-mute">Not run yet.</p>}
        <p className="text-xs text-jh-mute">Runs once a day, on the first check after the hour you chose. If a run is missed it is picked up the next hour.</p>
      </section>
    </div>
  );
}

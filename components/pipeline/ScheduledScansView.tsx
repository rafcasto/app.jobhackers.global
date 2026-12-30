"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import type { Profile, ScanSchedule } from "@/lib/pipeline/types";
import QuickScoreMode from "@/components/settings/QuickScoreMode";
import { useText } from "@/components/text/TextProvider";
import { RECORDS_TEXT } from "@/lib/text/records";

const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

// career-ops' Scheduled scans (web /scheduled-scans), on the server: once a day, at the hour you choose, your portals
// are scanned — the same scan Explore runs — whether or not a browser is open. With automatic triage the new roles go
// through triage into your inbox; with manual triage they wait in Explore, unscored. Off by default.
// Lives under True North › Target companies (`embedded`: that page already gives the heading).
export default function ScheduledScansView({ embedded = false }: { embedded?: boolean }) {
  const tx = useText(RECORDS_TEXT);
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
      {!embedded && <PageHeader eyebrow="True North" title={tx("records.scans.schedule-scoring")} intro={tx("records.scans.we-scan-on-our-server-so")} />}
      <section className="card space-y-4 p-6" aria-label="Daily scan">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1" checked={cur.enabled} onChange={(e) => { setDraft({ ...cur, enabled: e.target.checked }); setSaved(false); }} />
          <span><span className="font-semibold text-jh-ink">{tx("records.scans.scan-my-portals-every-day")}</span><span className="block text-xs text-jh-mute">{tx("records.scans.your-tracked-companies-and-job-boards")}</span></span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <label className="label mb-0" htmlFor="ss-hour">{tx("records.scans.at")}</label>
          <select id="ss-hour" className="field h-9 w-auto py-0" value={cur.hour} disabled={!cur.enabled} onChange={(e) => { setDraft({ ...cur, hour: Number(e.target.value) }); setSaved(false); }}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
          <span className="text-sm text-jh-mute">{tx("records.scans.your-time")}{s?.tz ?? browserTz()})</span>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={save} disabled={busy || !draft} className="btn-primary btn-sm">{busy ? tx("records.scans.saving") : tx("records.scans.save")}</button>
          {saved && !draft && <span className="flex items-center gap-1 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}{tx("records.scans.saved")}</span>}
        </div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </section>
      <QuickScoreMode uid={user?.uid} profile={profile} />
      <section className="space-y-2" aria-label="Last run">
        <p className="section-label">{tx("records.scans.last-run")}</p>
        {s?.lastRunAt ? <p className="text-sm text-jh-body">{new Date(s.lastRunAt).toLocaleString()} — {s.lastResult} <Link href="/explore" className="link text-sm">{tx("records.scans.open-find-jobs")}</Link></p> : <p className="text-sm text-jh-mute">{tx("records.scans.not-run-yet")}</p>}
        <p className="text-xs text-jh-mute">{tx("records.scans.runs-once-a-day-on-the")}</p>
      </section>
    </div>
  );
}

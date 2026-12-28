"use client";

import { useEffect, useState } from "react";
import Stats, { ShareBar } from "@/components/access/Stats";
import { EmptyState, Mono, SectionHeading } from "@/components/pipeline/shared";
import Segmented from "@/components/shell/Segmented";
import type { OutboundReport } from "@/lib/access/outbound";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;
type Days = "7" | "30" | "90";

export default function OutboundTab({ call }: { call: Call }) {
  const [days, setDays] = useState<Days>("30");
  const [loaded, setLoaded] = useState<{ days: Days; report?: OutboundReport; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    call<OutboundReport>(`/api/admin/outbound?days=${days}`).then((report) => { if (live) setLoaded({ days, report }); }).catch((e) => { if (live) setLoaded({ days, error: e instanceof Error ? e.message : "Couldn't load the clicks." }); });
    return () => { live = false; };
  }, [call, days]);
  const now = loaded?.days === days ? loaded : null, report = now?.report;

  return (
    <div className="space-y-8">
      <Segmented<Days> items={[{ key: "7", label: "7 days" }, { key: "30", label: "30 days" }, { key: "90", label: "90 days" }]} value={days} onChange={setDays} label="Period" />
      {now?.error && <p role="alert" className="text-sm text-jh-red">{now.error}</p>}
      {!now && <p className="text-jh-mute animate-pulse">Loading…</p>}
      {report && (report.clicks === 0 ? <div className="card p-6"><EmptyState title="No clicks in this period" body="Each time someone goes from the landing page to jobhackers.global, it is counted here." /></div> : (
        <section className="space-y-3" aria-label="Clicks to jobhackers.global">
          <div className="space-y-3 pb-5">
            <p className="text-sm text-jh-mute">From the landing page to jobhackers.global</p>
            <Stats items={[["Visitors", report.visitors], ["Clicks", report.clicks]]} />
          </div>
          <SectionHeading count={report.bySource.length}>By button</SectionHeading>
          <ol className="rows">
            {report.bySource.map((s) => (
              <li key={s.from} className="row grid-cols-[minmax(0,1fr)_auto] py-3">
                <span className="min-w-0"><span className="text-ui text-jh-ink">{s.label}</span><ShareBar part={s.clicks} total={report.clicks} /></span>
                <span className="text-sm text-jh-mute"><Mono className="text-jh-ink">{s.visitors}</Mono> visitor{s.visitors === 1 ? "" : "s"} · <Mono className="text-jh-ink">{s.clicks}</Mono> click{s.clicks === 1 ? "" : "s"}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-jh-mute">Visitors are approximate: the same person on two devices or networks counts twice, and people sharing both a network and a browser version count once. Known bots are left out.{report.truncated ? " This period had more clicks than were read, so the totals are a minimum." : ""}</p>
        </section>
      ))}
    </div>
  );
}

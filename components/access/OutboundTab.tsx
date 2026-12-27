"use client";

import { useEffect, useState } from "react";
import { EmptyState, Mono, SectionHeading } from "@/components/pipeline/shared";
import Segmented from "@/components/shell/Segmented";
import type { OutboundReport } from "@/lib/access/outbound";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;
type Days = "7" | "30" | "90";
const n = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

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
          <p className="text-jh-body"><strong className="text-2xl text-jh-ink">{n(report.visitors, "visitor")}</strong> went to jobhackers.global, in {n(report.clicks, "click")}.</p>
          <SectionHeading count={report.bySource.length}>By button</SectionHeading>
          <ol className="rows">
            {report.bySource.map((s) => (
              <li key={s.from} className="row grid-cols-[minmax(0,1fr)_auto]">
                <span className="text-ui text-jh-ink">{s.label}</span>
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

"use client";

import { useEffect, useState } from "react";
import type { Call } from "@/lib/access/useApi";

interface Version<T> { at: number; by: string; from: T | null; to: T | null }

/** What was published here before. "Use this" puts a wording back in the form; nothing changes until it is published. */
export default function History<T>({ call, id, show, onUse }: { call: Call; id: string; show: (value: T | null) => string; onUse: (value: T | null) => void }) {
  const [versions, setVersions] = useState<Version<T>[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    call<{ versions: Version<T>[] }>(`/api/editor/history?key=${encodeURIComponent(id)}`)
      .then((r) => { if (live) setVersions(r.versions); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load the history."); });
    return () => { live = false; };
  }, [call, id]);

  if (error) return <p role="alert" className="text-sm text-jh-red">{error}</p>;
  if (!versions) return <p className="animate-pulse text-sm text-jh-mute">Loading…</p>;
  if (versions.length === 0) return <p className="text-sm text-jh-mute">Nothing has been published here yet.</p>;
  const when = (at: number) => new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  const last = versions[versions.length - 1];
  const rows = [...versions.map((v) => ({ key: String(v.at), note: `${when(v.at)} · ${v.by}`, value: v.to })), { key: "before", note: `Before ${when(last.at)}`, value: last.from }];
  return (
    <ol className="rows">
      {rows.map((r) => (
        <li key={r.key} className="row grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0"><p className="break-words text-sm text-jh-ink">{show(r.value)}</p><p className="break-words text-xs text-jh-mute">{r.note}</p></div>
          <button type="button" className="quiet" onClick={() => onUse(r.value)}>Use this</button>
        </li>
      ))}
    </ol>
  );
}

"use client";

import { useState } from "react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { fieldLabel } from "@/lib/text/layout";
import { MAX_CHANGES } from "@/lib/text/registry";

/** One text waiting to be published. `problem`: why it can't be yet. `mine`: changed on this visit, so ticked. */
export interface Waiting { key: string; path: string; from: string; to: string; problem: string | null; mine: boolean }

/** Before and after for everything not published, by page; what is ticked is published together. */
export default function ReviewSheet({ rows, busy, error, onPublish, onClose }: { rows: readonly Waiting[]; busy: boolean; error: string | null; onPublish: (keys: string[]) => void; onClose: () => void }) {
  const [off, setOff] = useState<ReadonlySet<string>>(() => new Set(rows.filter((r) => !r.mine).map((r) => r.key)));
  const ready = rows.filter((r) => !r.problem && !off.has(r.key)).map((r) => r.key), many = ready.length > MAX_CHANGES;
  const flip = (key: string) => setOff((s) => { const next = new Set(s); if (!next.delete(key)) next.add(key); return next; });
  const pages = [...new Set(rows.map((r) => r.path))];
  return (
    <Sheet title="Review and publish" description="Members see these the next time they open or reload the app." onClose={onClose} size="lg" dirty
      footer={<SheetFooter primary={{ label: ready.length ? `Publish ${ready.length} text${ready.length === 1 ? "" : "s"}` : "Publish", busyLabel: "Publishing…", busy, disabled: !ready.length || many, onClick: () => onPublish(ready) }} secondary={{ label: "Back to editing", onClick: onClose }} />}>
      <div className="space-y-6">
        {(error || many) && <p role="alert" className="text-sm text-jh-red">{many ? `Publish up to ${MAX_CHANGES} at a time: untick some.` : error}</p>}
        {rows.length === 0 && <p className="text-sm text-jh-mute">Nothing to publish: the words are the ones members already see.</p>}
        {pages.map((path) => (
          <section key={path} aria-label={path}>
            <h3 className="text-sm">{path}</h3>
            <ul className="rows mt-2">
              {rows.filter((r) => r.path === path).map((r) => (
                <li key={r.key}>
                  <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-3">
                    <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-jh-ink" checked={!r.problem && !off.has(r.key)} disabled={!!r.problem || busy} onChange={() => flip(r.key)} />
                    <span className="min-w-0 flex-1 break-words">
                      <span className="block text-xs text-jh-mute">{fieldLabel(r.key)}{!r.mine && " · saved draft, not from this visit"}</span>
                      <span className="block text-sm text-jh-mute"><span className="sr-only">Now: </span><del>{r.from}</del></span>
                      <span className="block text-ui text-jh-ink"><span className="sr-only">New: </span>{r.to}</span>
                      {r.problem && <span className="block text-sm text-jh-red">{r.problem}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}

"use client";

import { useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { auditMarkers, cleanMarkers } from "@/lib/pipeline/hiddenMarkers";
import { KitWord as Word } from "@/components/pipeline/Words";

// clean-markers.mjs on a finished draft: hidden characters named and counted, removed on one click.
export default function MarkerAudit({ text, onClean }: { text: string; onClean: (cleaned: string) => void }) {
  const [keepJoiners, setKeepJoiners] = useState(false);
  const [ascii, setAscii] = useState(false);
  const a = useMemo(() => auditMarkers(text, keepJoiners), [text, keepJoiners]);
  if (a.total === 0 && !a.joinersMatter) return null;
  return (
    <div className="space-y-1.5 rounded-sm border border-jh-line p-3 text-sm" role="status">
      {a.total > 0 ? (
        <p className="text-jh-ink"><span className="font-semibold"><Word k="kit.markers.hidden-characters-in-this-draft" /></span> {Object.entries(a.found).map(([k, n]) => `${k} ×${n}`).join(", ")}. <span className="text-jh-mute"><Word k="kit.markers.usually-carried-in-from-the-posting" /></span></p>
      ) : <p className="flex items-center gap-1.5 text-jh-mute"><ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden /> No hidden characters{a.kept ? `; ${a.kept} joiner${a.kept === 1 ? "" : "s"} kept for spelling` : ""}.</p>}
      <div className="flex flex-wrap items-center gap-4 text-xs text-jh-mute">
        {a.joinersMatter && <label className="flex items-center gap-1.5"><input type="checkbox" checked={keepJoiners} onChange={(e) => setKeepJoiners(e.target.checked)} />{" "}<Word k="kit.markers.keep-the-joiners-emoji-persian-or" /></label>}
        {a.total > 0 && <label className="flex items-center gap-1.5"><input type="checkbox" checked={ascii} onChange={(e) => setAscii(e.target.checked)} />{" "}<Word k="kit.markers.also-use-plain-quotes-and-dashes" /></label>}
        {a.total > 0 && <button type="button" onClick={() => onClean(cleanMarkers(text, { ascii, keepJoiners }))} className="btn-secondary btn-sm"><Word k="kit.markers.remove-them" /></button>}
      </div>
    </div>
  );
}

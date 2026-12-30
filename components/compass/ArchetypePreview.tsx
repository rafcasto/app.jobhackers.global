"use client";

import { paths, useLiveDoc } from "@/lib/firestore/db";
import { previewLine } from "@/lib/search/archetypes";
import type { SearchProfile } from "@/lib/search/expand";
import { useText } from "@/components/text/TextProvider";
import { NORTH_TEXT } from "@/lib/text/north";

// Under the archetypes box: how the text was read, one line per archetype, straight from the cached profile the scan
// uses. Read-only — if it's wrong, the member edits their own words and saves; nothing else to set.
export default function ArchetypePreview({ uid, draft, saved, refreshing, error }: { uid: string | undefined; draft: string; saved: string; refreshing: boolean; error: string | null }) {
  const tx = useText(NORTH_TEXT);
  const { data: profile } = useLiveDoc<SearchProfile>(uid ? paths.searchProfile(uid) : null);
  const dirty = draft.trim() !== saved.trim();
  const archetypes = profile?.archetypes ?? [];
  if (!saved.trim() && !dirty) return null;
  return (
    <div className="mt-3 rounded-lg border border-jh-line bg-jh-mist/40 px-3 py-2" aria-live="polite">
      <p className="label mb-1">{tx("north.roles.how-this-reads")}{dirty ? ` ${tx("north.roles.save-to-read-it-again")}` : refreshing ? ` ${tx("north.roles.reading")}` : ""}</p>
      {error ? <p className="text-xs text-jh-red">{error}</p> : null}
      {archetypes.length === 0 ? (
        <p className="text-xs text-jh-mute">{refreshing ? tx("north.roles.reading-your-archetypes") : dirty ? tx("north.roles.nothing-read-yet") : tx("north.roles.nothing-read-yet-save-and-this")}</p>
      ) : (
        <ul className="space-y-1">
          {archetypes.map((a, i) => (
            <li key={`${a.name}-${i}`} className={`text-xs ${a.fit === "adjacent" ? "text-jh-mute" : "text-jh-body"}`}>{previewLine(a)}</li>
          ))}
        </ul>
      )}
      {profile?.source === "fallback" && !refreshing ? <p className="mt-1 text-xs text-jh-mute">{tx("north.roles.read-without-the-ai-for-now")}</p> : null}
    </div>
  );
}

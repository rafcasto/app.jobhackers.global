"use client";

import { paths, useLiveDoc } from "@/lib/firestore/db";
import { previewLine } from "@/lib/search/archetypes";
import type { SearchProfile } from "@/lib/search/expand";

// Under the archetypes box: how the text was read, one line per archetype, straight from the cached profile the scan
// uses. Read-only — if it's wrong, the member edits their own words and saves; nothing else to set.
export default function ArchetypePreview({ uid, draft, saved, refreshing, error }: { uid: string | undefined; draft: string; saved: string; refreshing: boolean; error: string | null }) {
  const { data: profile } = useLiveDoc<SearchProfile>(uid ? paths.searchProfile(uid) : null);
  const dirty = draft.trim() !== saved.trim();
  const archetypes = profile?.archetypes ?? [];
  if (!saved.trim() && !dirty) return null;
  return (
    <div className="mt-3 rounded-lg border border-jh-line bg-jh-mist/40 px-3 py-2" aria-live="polite">
      <p className="label mb-1">How this reads{dirty ? " — save to read it again" : refreshing ? " — reading…" : ""}</p>
      {error ? <p className="text-xs text-jh-red">{error}</p> : null}
      {archetypes.length === 0 ? (
        <p className="text-xs text-jh-mute">{refreshing ? "Reading your archetypes…" : dirty ? "Nothing read yet." : "Nothing read yet — save, and this fills in."}</p>
      ) : (
        <ul className="space-y-1">
          {archetypes.map((a, i) => (
            <li key={`${a.name}-${i}`} className={`text-xs ${a.fit === "adjacent" ? "text-jh-mute" : "text-jh-body"}`}>{previewLine(a)}</li>
          ))}
        </ul>
      )}
      {profile?.source === "fallback" && !refreshing ? <p className="mt-1 text-xs text-jh-mute">Read without the AI for now — the names alone. It will try again later.</p> : null}
    </div>
  );
}

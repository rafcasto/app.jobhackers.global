"use client";

import Link from "next/link";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { coveredBy } from "@/lib/search/archetypes";
import type { SearchProfile } from "@/lib/search/expand";

const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean);
const ROLES_HREF = "/profile/targets?section=roles";

// Under Portals › Title filter: what the scan already matches from Targets › Target roles, read by the AI out of the
// archetypes text (the same cached profile the scan uses) — so the member types here only what that list lacks.
// Under Extra titles, a line an archetype already catches is named, so it isn't kept as a duplicate.
export default function ArchetypeTitles({ uid, field, draft }: { uid: string | undefined; field: string; draft: string }) {
  const { data: profile, loading } = useLiveDoc<SearchProfile>(uid ? paths.searchProfile(uid) : null);
  if (loading) return null;
  const archetypes = profile?.archetypes ?? [];
  if (archetypes.length === 0) {
    return field === "keywords" ? <p className="mt-2 text-xs text-jh-mute">No archetypes read yet. Describe them under <Link href={ROLES_HREF} className="link text-xs">Targets › Target roles</Link> and the titles they cover show here — then you only add what&rsquo;s missing.</p> : null;
  }

  if (field === "keywords") {
    const dupes = lines(draft).map((k) => ({ k, by: coveredBy(k, archetypes) })).filter((x) => x.by);
    return (
      <div className="mt-2 space-y-2 rounded-sm border border-jh-line bg-jh-mist/40 p-3 text-xs">
        <p className="text-jh-mute">Already matched from your <Link href={ROLES_HREF} className="link text-xs">archetypes</Link> — no need to type these:</p>
        <ul className="space-y-1">
          {archetypes.map((a, i) => {
            const titles = [a.name, ...a.titles.filter((t) => t.toLowerCase() !== a.name.toLowerCase())];
            return <li key={`${a.name}-${i}`} className={a.fit === "adjacent" ? "text-jh-mute" : "text-jh-body"}><span className="text-jh-ink">{a.name}</span> <span className="text-jh-mute">({a.fit})</span>: {titles.join(", ")}</li>;
          })}
        </ul>
        {dupes.length > 0 && <p className="text-jh-body"><span className="font-semibold text-jh-ink">Already covered:</span> {dupes.map((d) => `${d.k} (by ${d.by})`).join(", ")} — you can delete {dupes.length === 1 ? "it" : "them"}.</p>}
        {profile?.source === "fallback" && <p className="text-jh-mute">Read without the AI for now — the archetype names alone. It will try again later.</p>}
      </div>
    );
  }

  if (field === "exclude") {
    const skips = archetypes.filter((a) => a.exclude.length);
    if (!skips.length) return null;
    return (
      <div className="mt-2 space-y-1 rounded-sm border border-jh-line bg-jh-mist/40 p-3 text-xs">
        <p className="text-jh-mute">Your archetypes already rule these out, each for its own archetype. Add a word here only to rule it out everywhere:</p>
        <ul className="space-y-1">{skips.map((a, i) => <li key={`${a.name}-${i}`} className="text-jh-body"><span className="text-jh-ink">{a.name}</span>: {a.exclude.join(", ")}</li>)}</ul>
      </div>
    );
  }
  return null;
}

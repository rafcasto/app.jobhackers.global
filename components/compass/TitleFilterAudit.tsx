"use client";

import { useMemo } from "react";
import { paths, useLiveCollection } from "@/lib/firestore/db";
import type { DiscoverCandidate } from "@/lib/discover/candidates";
import { auditTitleFilter } from "@/lib/discover/filterAudit";

// filter-audit.mjs under Portals › Title filter › Extra titles, replayed live over the draft: which keywords earn their keep.
export default function TitleFilterAudit({ uid, draft }: { uid?: string; draft: string }) {
  const { data: candidates, loading } = useLiveCollection<DiscoverCandidate>(uid, paths.discoverCandidates, "foundAt");
  const keywords = useMemo(() => draft.split("\n").map((l) => l.trim()).filter(Boolean), [draft]);
  const a = useMemo(() => auditTitleFilter(keywords, candidates.map((c) => ({ title: c.role, url: c.url, score: c.triage?.score ?? null }))), [keywords, candidates]);
  if (loading || keywords.length === 0) return null;
  if (a.offers === 0) return <p className="mt-2 text-xs text-jh-mute">No scanned postings yet — once a scan keeps some, this shows which keywords catch them.</p>;
  return (
    <div className="mt-2 space-y-2 rounded-sm border border-jh-line p-3 text-xs">
      <p className="text-jh-mute">Replayed over the {a.offers} postings your scans kept. <span className="text-jh-body">Unique</span> = postings only that keyword catches — the number that matters.</p>
      <ol className="space-y-1">
        {a.rows.map((r) => (
          <li key={r.keyword} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3" title={r.examples.join(" · ")}>
            <span className="truncate text-jh-ink">{r.keyword}</span>
            <span className="font-mono text-jh-mute">{r.hits} caught · {r.unique} unique{r.avgScore !== null ? ` · avg ${r.avgScore}` : ""}</span>
          </li>
        ))}
      </ol>
      {a.dead.length > 0 && <p className="text-jh-body"><span className="font-semibold text-jh-ink">Never matched:</span> {a.dead.join(", ")}.</p>}
      {a.redundant.length > 0 && <p className="text-jh-body"><span className="font-semibold text-jh-ink">Redundant</span> (another keyword always catches the same postings — removing it loses nothing): {a.redundant.join(", ")}.</p>}
      {a.noisy.length > 0 && <p className="text-jh-body"><span className="font-semibold text-jh-ink">Noisy</span> (lets in a lot that scores badly): {a.noisy.map((n) => `${n.keyword} (${n.hits}, avg ${n.avgScore})`).join(", ")}.</p>}
      {a.duplicates.length > 0 && <p className="text-jh-body"><span className="font-semibold text-jh-ink">Duplicates</span> of a keyword above: {a.duplicates.join(", ")}.</p>}
      {a.unmatchedRows > 0 && <p className="text-jh-mute">{a.unmatchedRows} kept posting{a.unmatchedRows === 1 ? "" : "s"} match none of these — the filter changed since, or the AI read them from your archetypes.</p>}
      <p className="text-jh-mute">Scores are each posting&rsquo;s quick score. Zero tokens.</p>
    </div>
  );
}

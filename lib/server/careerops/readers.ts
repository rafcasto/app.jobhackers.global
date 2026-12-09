import "server-only";
import { PROVIDERS, makeHttpCtx, resolveProvider } from "@/lib/discover/careerops/providers-index.mjs";
import { labelFor, type JobBoardEntry } from "@/lib/discover/jobBoards";
import type { BoardJob } from "@/lib/posting/ats";
import { toBoardJob, type UpstreamJob } from "@/lib/discover/boardJob";

// career-ops' provider layer, run on the server: the routing is upstream's resolveProvider (an explicit `provider:`
// first, else each provider's detect() on the entry's careers_url, in the same alphabetical order scan.mjs loads them)
// and the requests go through upstream's HTTP transport (its SSRF address guard, DNS memoisation, host pacing,
// retries). Only the result is ours: each upstream Job becomes the BoardJob Discover filters, dedups and scores.

interface Provider { id: string; fetch: (entry: Record<string, unknown>, ctx: unknown) => Promise<UpstreamJob[]> }

/** A tracked-companies or job_boards entry: { name, careers_url?, provider?, …provider options }. */
export type ReaderEntry = { name: string; careers_url?: string; provider?: string; [option: string]: unknown };

export interface Reader { id: string; label: string; provider: Provider }

/** The provider scan.mjs would use for this entry, or null when none claims it (an `{ error }` for an unknown explicit id). */
export function readerFor(entry: ReaderEntry): Reader | { error: string } | null {
  const r = resolveProvider(entry, PROVIDERS) as { provider?: Provider; error?: string } | null;
  if (!r) return null;
  if (r.error || !r.provider) return { error: r.error ?? "no provider" };
  return { id: r.provider.id, label: labelFor(r.provider.id), provider: r.provider };
}

/** Read one entry with its provider; rejects after `timeoutMs` (the provider's own requests are left to finish). */
export async function readWith(reader: Reader, entry: ReaderEntry, timeoutMs: number, judge?: (j: UpstreamJob) => string): Promise<BoardJob[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${reader.label} didn't answer within ${Math.round(timeoutMs / 1000)}s`)), timeoutMs); });
  try {
    const jobs = await Promise.race([reader.provider.fetch(entry, makeHttpCtx()), timeout]);
    return (Array.isArray(jobs) ? jobs : []).map((j) => toBoardJob(j, judge)).filter((j): j is BoardJob => !!j);
  } finally { clearTimeout(timer); }
}

/** A job_boards catalog entry as the reader entry upstream expects (portals.yml fields, unchanged). */
export const boardEntry = (b: JobBoardEntry): ReaderEntry => ({ ...b });

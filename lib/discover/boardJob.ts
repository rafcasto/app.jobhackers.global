import type { BoardJob } from "../posting/ats";

/** One upstream provider's Job, as career-ops' providers/_types.js documents it (the fields Discover reads). */
export interface UpstreamJob { title?: string; url?: string; company?: string; location?: string; postedAt?: number; requisitionId?: string; description?: string; eligibilityText?: string }

/**
 * An upstream Job as the BoardJob Discover filters, dedups and scores: an absolute URL and a title, or nothing.
 * `judge` (lib/discover/eligibility.ts) reads the description while it's here; only the phrase it returns is kept.
 */
export function toBoardJob(j: UpstreamJob, judge?: (j: UpstreamJob) => string): BoardJob | null {
  const title = (j.title ?? "").trim(), url = (j.url ?? "").trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  const restricted = judge?.(j) || undefined;
  return { ...(restricted ? { restricted } : {}), id: j.requisitionId || url, title, url, location: (j.location ?? "").trim(), postedAt: typeof j.postedAt === "number" && Number.isFinite(j.postedAt) ? new Date(j.postedAt).toISOString().slice(0, 10) : null, company: (j.company ?? "").trim() };
}

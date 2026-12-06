import type { BoardJob } from "../posting/ats";

/** One upstream provider's Job, as career-ops' providers/_types.js documents it (the fields Discover reads). */
export interface UpstreamJob { title?: string; url?: string; company?: string; location?: string; postedAt?: number; requisitionId?: string }

/** An upstream Job as the BoardJob Discover filters, dedups and scores: an absolute URL and a title, or nothing. */
export function toBoardJob(j: UpstreamJob): BoardJob | null {
  const title = (j.title ?? "").trim(), url = (j.url ?? "").trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  return { id: j.requisitionId || url, title, url, location: (j.location ?? "").trim(), postedAt: typeof j.postedAt === "number" && Number.isFinite(j.postedAt) ? new Date(j.postedAt).toISOString().slice(0, 10) : null, company: (j.company ?? "").trim() };
}

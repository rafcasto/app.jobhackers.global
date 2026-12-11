import type { BoardJob, JobSalary } from "../posting/ats";

/** One upstream provider's Job, as career-ops' providers/_types.js documents it (the fields Discover reads). */
export interface UpstreamJob { title?: string; url?: string; company?: string; location?: string; postedAt?: number; requisitionId?: string; description?: string; eligibilityText?: string; salary?: { min?: unknown; max?: unknown; currency?: unknown }; workplaceType?: string; employmentType?: string }

/**
 * An upstream Job as the BoardJob Discover filters, dedups and scores: an absolute URL and a title, or nothing.
 * `judge` (lib/discover/eligibility.ts) reads the description while it's here; only the phrase it returns is kept.
 */
export function toBoardJob(j: UpstreamJob, judge?: (j: UpstreamJob) => string): BoardJob | null {
  const title = (j.title ?? "").trim(), url = (j.url ?? "").trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  const restricted = judge?.(j) || undefined;
  return { ...(restricted ? { restricted } : {}), id: j.requisitionId || url, title, url, location: (j.location ?? "").trim(), postedAt: typeof j.postedAt === "number" && Number.isFinite(j.postedAt) ? new Date(j.postedAt).toISOString().slice(0, 10) : null, company: (j.company ?? "").trim(), ...jobFields(j) };
}

/** The salary, workplace and employment type a source gave, kept only when well formed. */
export function jobFields(j: Pick<UpstreamJob, "salary" | "workplaceType" | "employmentType">): Pick<BoardJob, "salary" | "workplaceType" | "employmentType"> {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
  const s = j.salary, min = num(s?.min), max = num(s?.max);
  const salary: JobSalary | undefined = min !== undefined || max !== undefined ? { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}), ...(typeof s?.currency === "string" && s.currency.trim() ? { currency: s.currency.trim().toUpperCase().slice(0, 8) } : {}) } : undefined;
  const short = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : undefined);
  const workplaceType = short(j.workplaceType), employmentType = short(j.employmentType);
  return { ...(salary ? { salary } : {}), ...(workplaceType ? { workplaceType } : {}), ...(employmentType ? { employmentType } : {}) };
}

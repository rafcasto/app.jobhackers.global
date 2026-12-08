import { normalizeTextKey } from "@/lib/discover/careerops/dedup.mjs";
import type { Application } from "./types";

// career-ops' sponsor-check.mjs --tracker reads applications.md through extractTrackerCompanies: one entry per distinct
// employer under tracker-utils' normalizeCompany key (the tracker's own same-company identity), the first spelling
// kept, every row under it kept as context. The app's tracker is its applications, so the same grouping runs on them.

export interface TrackerEmployer { company: string; rows: Pick<Application, "id" | "role" | "state" | "score">[] }

/** sponsor-check.mjs extractTrackerCompanies' grouping, over the app's applications. */
export function trackerCompanies(apps: readonly Pick<Application, "id" | "company" | "role" | "state" | "score">[]): TrackerEmployer[] {
  const seen = new Map<string, TrackerEmployer>();
  for (const a of apps) {
    const company = (a.company ?? "").trim();
    if (!company) continue;
    const key = (normalizeTextKey(company) as string) || company.toLowerCase();
    if (!seen.has(key)) seen.set(key, { company, rows: [] });
    seen.get(key)!.rows.push({ id: a.id, role: a.role, state: a.state, score: a.score ?? null });
  }
  return [...seen.values()];
}

/** The sweep's upper bound per request — a tracker larger than this is checked in pages. */
export const SWEEP_MAX = 300;

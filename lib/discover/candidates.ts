// Discover's queue: each new role a scan finds becomes a candidate (users/{uid}/discoverCandidates/{key}), gets
// career-ops' triage (lib/server/triage.ts → triagePosting: fetched, liveness-checked, scored against the brief),
// and is routed by its score. At or above TRIAGE_PASS_MIN (3.5) it goes straight to the inbox, already scored; below,
// it stays on Discover for the member to send to the inbox or dismiss.
//
// The candidates are also the scan history (career-ops' data/scan-history.tsv): a URL that has a candidate is never
// scored again. Dedup follows scan.mjs: the exact URL, then the company+role identity (companyRoleDedupKey), against
// the tracker and the candidates already kept.

import { companyStemForDedup, defaultCompanyNormalizer, normalizeRoleForDedup } from "./careerops/dedup.mjs";
import { TRIAGE_PASS_MIN } from "../pipeline/stages";
import type { Application, Triage } from "../pipeline/types";
import type { JobSalary } from "../posting/ats";

export const CANDIDATES_COLLECTION = "discoverCandidates";
/** Roles scored per request to /api/discover/score — small enough to finish well inside the route's time limit. */
export const SCORE_BATCH = 6;
/** New roles scored after one scan; the rest wait on the page with a button, so a broad scan never runs up a large bill. */
export const SCORE_PER_SCAN = 60;

/** closed: the liveness check found the posting gone — dropped, as career-ops' scan --verify drops dead postings. */
export type CandidateStatus = "inbox" | "decide" | "dismissed" | "closed" | "error";

export interface DiscoverCandidate {
  id: string;
  url: string; company: string; role: string; location: string; postedAt: string | null;
  /** The board it came from ("Greenhouse", "Ashby…, read in your browser"). */
  source: string;
  status: CandidateStatus;
  triage: Triage | null;
  error?: string | null;
  /** The posting text read for the triage, kept so "Inbox" later needs no second fetch. */
  jd?: string | null;
  liveness?: Application["liveness"];
  /** Set once it is on the tracker — automatically (score ≥ 3.5) or by the member. */
  applicationId?: string | null;
  foundAt: number; updatedAt: number;
  /** Set when a description filter hid it (stored dismissed, so the next scan doesn't read it again). */
  filtered?: "content" | "visa" | "years";
  /** experience_filter's `yrs:` segment ("yrs: 5+ above band"), when that filter is on. */
  years?: string;
}

/** One role as a scan returns it, plus the board it came from. */
/** restricted: the scan's country-eligibility phrase (BoardJob.restricted), when it found one. jd: the ad's text when the
 *  browser already read it (a site that challenges the server — read-postings), so triage doesn't fetch it. */
export interface ScanRole { url: string; company: string; role: string; location: string; postedAt: string | null; source: string; restricted?: string; jd?: string; salary?: JobSalary; workplaceType?: string; employmentType?: string }
/** The longest ad text a role may carry to triage. */
export const ROLE_JD_MAX = 60_000;

/** scan.mjs's URL identity, simplified to what the tracker compares on: no trailing slash, no case. */
export const urlKey = (url: string) => url.trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();

/** A Firestore-safe document id for a URL (FNV-1a + length), stable across runs. */
export function candidateId(url: string): string {
  const s = urlKey(url);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(36)}${s.length.toString(36)}`;
}

/** scan.mjs's companyRoleDedupKey (no location): null when there is no employer to key on, as upstream skips those. */
export function companyRoleKey(company: string, role: string): string | null {
  const c = companyStemForDedup(defaultCompanyNormalizer(company));
  if (!c || !role?.trim()) return null;
  return `${c}::${normalizeRoleForDedup(role)}`;
}

/** The inbox gate: a first-pass score of 3.5 or more (TRIAGE_PASS_MIN), or the Priority Override List's forced PASS. */
export function goesToInbox(t: Triage | null | undefined): boolean {
  if (!t) return false;
  if (t.override === "priority") return true;
  return typeof t.score === "number" && t.score >= TRIAGE_PASS_MIN;
}

/** Split scan roles into the ones to score and the ones already known — by URL, then company+role, as scan.mjs dedups. */
export function newRoles(roles: ScanRole[], known: { urls: Iterable<string>; companyRoles: Iterable<string> }): { fresh: ScanRole[]; duplicate: number } {
  const urls = new Set([...known.urls].map(urlKey)), pairs = new Set(known.companyRoles);
  const fresh: ScanRole[] = []; let duplicate = 0;
  for (const r of roles) {
    const u = urlKey(r.url), cr = companyRoleKey(r.company, r.role);
    if (urls.has(u) || (cr && pairs.has(cr))) { duplicate++; continue; }
    urls.add(u); if (cr) pairs.add(cr);
    fresh.push(r);
  }
  return { fresh, duplicate };
}

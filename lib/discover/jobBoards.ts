// career-ops' `job_boards` (portals.yml): multi-employer boards read by the same provider layer as the tracked
// companies (lib/discover/careerops/upstream/providers, vendored), each posting carrying its own employer. profile ›
// Target companies › Job boards lists them by name, one per line; Discover reads the ones listed.
//
// The catalog is the template's own job_boards entries (templates/portals.example.yml, as written: provider, URL,
// options) plus the board-wide providers that read with nothing but `provider:` set, as docs/SUPPORTED_JOB_BOARDS.md
// describes them ("Configure with `provider: remoteok`"). Those were each read live on 2026-12-07; tests check every id
// still names a vendored provider. Until the member saves the section, the template's enabled boards are used.

import { JOB_BOARDS, PROVIDER_LABELS } from "./careerops/job-boards.mjs";
import type { Workbook } from "../pipeline/types";

export const JOB_BOARDS_SECTION = "job-boards";
/** Job boards one scan reads, beside the tracked companies. */
export const JOB_BOARDS_MAX = 10;

/** A portals.yml job_boards entry: a name, a provider (or a careers_url it detects from), and provider options. */
export interface JobBoardEntry { name: string; provider?: string; careers_url?: string; enabled?: boolean; notes?: string; [option: string]: unknown }

/**
 * Board-wide providers that answered with postings when given only `provider:` (2026-12-07). Left out although they
 * answered: single-company providers (Atlassian, IBM, Tencent… — a tracked company, not a board) and Kariyer.net
 * (22,000 rows in one read, too large for a request).
 */
export const ZERO_CONFIG_BOARDS = [
  "himalayas", "remoteok", "remotive", "weworkremotely", "workingnomads", "jobicy", "nodesk", "4dayweek", "remote-com", "remotli", "jobspresso",
  "arbeitnow", "landingjobs", "getonbrd", "techinasia", "kalibrr", "thehub", "itjobs", "joinup", "manfred", "careerviet", "senjob", "flowxtra",
  "hackernews", "startup-jobs", "a16z-speedrun-talent", "generalist-world", "pythonorg", "cryptocurrencyjobs", "higheredjobs",
] as const;

export const labelFor = (provider: string) => (PROVIDER_LABELS as Record<string, string>)[provider] ?? provider;

/** Every board a member can list: the template's entries first, then the zero-config providers it doesn't already carry. */
export const JOB_BOARD_CATALOG: readonly JobBoardEntry[] = (() => {
  const out: JobBoardEntry[] = (JOB_BOARDS as JobBoardEntry[]).map((b) => ({ ...b }));
  const names = new Set(out.map((b) => b.name.toLowerCase()));
  const bare = new Set(out.filter((b) => b.provider && Object.keys(b).every((k) => ["name", "provider", "enabled", "notes"].includes(k))).map((b) => b.provider));
  for (const id of ZERO_CONFIG_BOARDS) {
    const name = labelFor(id);
    if (bare.has(id) || names.has(name.toLowerCase())) continue;
    out.push({ name, provider: id });
    names.add(name.toLowerCase());
  }
  return out;
})();

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

/** The section's list: what the member saved, or the template's enabled boards until they have. */
export function jobBoardNames(workbook: Workbook | null | undefined): { names: string[]; defaults: boolean } {
  const saved = workbook?.[JOB_BOARDS_SECTION];
  if (saved) return { names: lines(saved.boards), defaults: false };
  return { names: (JOB_BOARDS as JobBoardEntry[]).filter((b) => b.enabled).map((b) => b.name), defaults: true };
}

/** Names → catalog entries (case-insensitive), capped at JOB_BOARDS_MAX; names not in the catalog are returned apart. */
export function resolveJobBoards(names: string[]): { entries: JobBoardEntry[]; unknown: string[] } {
  const byName = new Map(JOB_BOARD_CATALOG.map((b) => [b.name.toLowerCase(), b]));
  const entries: JobBoardEntry[] = [], unknown: string[] = [], seen = new Set<string>();
  for (const n of names) {
    const b = byName.get(n.trim().toLowerCase());
    if (!b) { unknown.push(n); continue; }
    if (seen.has(b.name)) continue;
    seen.add(b.name); entries.push(b);
  }
  return { entries: entries.slice(0, JOB_BOARDS_MAX), unknown };
}

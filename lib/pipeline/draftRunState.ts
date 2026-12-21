import { NOTICE_DAYS, RUN_LIMIT_MS } from "./evaluationRunState";

// Drafts on a row: the versions each one keeps, and the slow ones' server runs. Pure — shared by the server
// (lib/server/draftRun.ts), the draft sheet, the kit list and the bell. Every finished draft saves itself; the row's own
// field (`research`, `tailoredCv`, …) stays the version in use, so the print view and every reader of it are unchanged.

// ---- Versions ----

/** One saved draft. `n` counts up per document and is never reused; `at` is 0 for a draft saved before versions existed. */
export interface DraftVersion { n: number; at: number; text: string }

/** How many versions of one document a row keeps, newest first. */
export const VERSION_CAP = 5;

/** A row's versions of one document, newest first. A draft saved before versions existed reads as version 1. */
export function versionsOf(stored: readonly DraftVersion[] | null | undefined, current: string | null | undefined): DraftVersion[] {
  if (stored?.length) return [...stored];
  return current?.trim() ? [{ n: 1, at: 0, text: current }] : [];
}

/** The list with a new draft on top. The same text twice is one version. */
export function addVersion(list: readonly DraftVersion[], text: string, at = Date.now()): DraftVersion[] {
  if (!text.trim() || list.some((v) => v.text === text)) return [...list];
  const n = list.reduce((max, v) => Math.max(max, v.n), 0) + 1;
  return [{ n, at, text }, ...list].slice(0, VERSION_CAP);
}

// ---- The drafts that run on the server ----

/** The slow drafts: started on the server, so the member may close the sheet — the bell says when each is ready. */
export const BACKGROUND_DRAFTS = {
  research: { label: "Company research", slug: "research", running: "Researching…" },
  tailoredCv: { label: "Tailored CV", slug: "tailored-cv", running: "Drafting…" },
  coverLetter: { label: "Cover letter", slug: "cover-letter", running: "Drafting…" },
} as const;
export type BackgroundDraftKey = keyof typeof BACKGROUND_DRAFTS;
export const BACKGROUND_DRAFT_KEYS = Object.keys(BACKGROUND_DRAFTS) as BackgroundDraftKey[];
export const isBackgroundDraft = (key: string): key is BackgroundDraftKey => Object.hasOwn(BACKGROUND_DRAFTS, key);

export type DraftRunStatus = "running" | "done" | "error";

/** The run's own document (`users/{uid}/draftRuns/{runId}`): the draft as it streams. */
export interface DraftRun { status: DraftRunStatus; applicationId: string; key: BackgroundDraftKey; startedAt: number; updatedAt: number; text: string; error?: string | null }

/** What the row carries for each background draft (`draftRuns.{key}`). `viewedAt`: when the member opened the result. */
export interface RowDraftRun { id: string; status: DraftRunStatus; startedAt: number; updatedAt: number; error?: string | null; viewedAt?: number | null }

/** The status as the member should see it: a run past the server's time limit reads as an error. */
export function draftStatus(r: Pick<RowDraftRun, "status" | "startedAt"> | null | undefined, now = Date.now()): DraftRunStatus | null {
  if (!r) return null;
  return r.status === "running" && now - r.startedAt > RUN_LIMIT_MS ? "error" : r.status;
}
export const DRAFT_TIMED_OUT = "The draft ran past the server's time limit and was cut off. Your last saved version is untouched: run it again.";

// ---- The bell ----

export interface DraftNotice { id: string; key: BackgroundDraftKey; kind: "running" | "ready" | "error"; at: number; company: string; role: string }
type NoticeRow = { id: string; company: string; role: string; draftRuns?: Partial<Record<string, RowDraftRun>> | null };

/** A row's draft notices: each run still going, and each outcome the member hasn't opened yet. */
export function draftNotices(rows: readonly NoticeRow[], now = Date.now()): DraftNotice[] {
  const out: DraftNotice[] = [];
  for (const row of rows) for (const key of BACKGROUND_DRAFT_KEYS) {
    const run = row.draftRuns?.[key], status = draftStatus(run, now);
    if (!run || !status) continue;
    const base = { id: row.id, key, company: row.company, role: row.role };
    if (status === "running") out.push({ ...base, kind: "running", at: run.startedAt });
    else if (!run.viewedAt && now - run.updatedAt <= NOTICE_DAYS * 24 * 3_600_000) out.push({ ...base, kind: status === "done" ? "ready" : "error", at: run.updatedAt });
  }
  return out;
}

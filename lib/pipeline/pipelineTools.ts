import { tabFromParam, type PipelineTab } from "./pipelineTabs";
import type { Application } from "./types";
import { STATE_LABEL } from "./stages";
import { reportStem } from "./reportLabel";

// career-ops' web inbox and Pipeline helpers, ported from web/src/lib: the seniority scale (seniority.mjs), the inbox
// sort preference (inbox-sort-pref.mjs), saved views (pipeline-views.mjs) and the tracker CSV (tracker-csv.mjs).

// ---- seniority.mjs: one scale, ordered senior → junior; first explicit match wins; a plain title reads as mid ----
export const SENIORITY_ORDER = ["lead", "staff", "senior", "mid", "junior", "intern"] as const;
export type Seniority = (typeof SENIORITY_ORDER)[number];
export const SENIORITY_LABEL: Record<Seniority, string> = { lead: "Lead", staff: "Staff", senior: "Senior", mid: "Mid", junior: "Junior", intern: "Intern" };
const SENIORITY_PATTERNS: ReadonlyArray<readonly [Seniority, RegExp]> = [
  ["lead", /\b(head|vp|vice president|director|chief|manager|mgr|lead)\b/],
  ["staff", /\b(staff|principal|distinguished|fellow|architect)\b/],
  ["senior", /\b(senior|sr\.?|snr)\b/],
  ["junior", /\b(junior|jr\.?|entry|graduate|associate)\b/],
  ["intern", /\b(intern|internship|working student|apprentice)\b/],
  ["mid", /\b(mid|intermediate)\b/],
];
export function explicitSeniority(phrase: string): Seniority | null {
  const t = ` ${String(phrase).toLowerCase()} `;
  for (const [level, re] of SENIORITY_PATTERNS) if (re.test(t)) return level;
  return null;
}
/** The inbox treats a plain IC title as mid. */
export const titleSeniority = (title: string): Seniority => explicitSeniority(title) ?? "mid";

// ---- the inbox facets' age windows (24h · 14d · 30d) ----
export const AGE_WINDOWS = [{ key: "24h", label: "24h", days: 1 }, { key: "14d", label: "14d", days: 14 }, { key: "30d", label: "30d", days: 30 }] as const;
export type AgeWindow = (typeof AGE_WINDOWS)[number]["key"];

// ---- inbox-sort-pref.mjs ----
export const INBOX_SORT_STORAGE_KEY = "career-ops:inbox-sort";
export const INBOX_SORT_MODES = ["fit", "newest"] as const;
export type InboxSort = (typeof INBOX_SORT_MODES)[number];
export const parseInboxSort = (v: unknown): InboxSort => (v === "newest" ? "newest" : "fit");

// ---- pipeline-views.mjs: at most 8 named views of the tracked list; the score floors upstream offers ----
export const VIEW_LIMIT = 8;
export const SCORE_FLOORS = [3.5, 4, 4.2] as const;
export const VIEWS_STORAGE_KEY = "career-ops:pipeline-views";
export interface PipelineView { name: string; tab: PipelineTab; q: string; min: number | null }

export function normalizeView(input: unknown): PipelineView | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  if (typeof raw.name !== "string") return null;
  const name = raw.name.trim();
  if (!name || name.length > 40) return null;
  let min: number | null = null;
  if (raw.min != null && raw.min !== "") {
    min = typeof raw.min === "number" ? raw.min : Number(raw.min);
    if (!Number.isFinite(min)) return null;
  }
  // upstream keeps the view's tab. A view saved before the tab strip (filter / stage) opens on its stage, else ALL.
  const tab = typeof raw.tab === "string" ? tabFromParam(raw.tab) : typeof raw.stage === "string" && raw.stage !== "discovered" ? tabFromParam(raw.stage) : "ALL";
  return { name, tab: tab === "INBOX" ? "ALL" : tab, q: typeof raw.q === "string" ? raw.q : "", min };
}
export function parseViews(raw: string | null | undefined): PipelineView[] {
  if (!raw) return [];
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v.map(normalizeView).filter((x): x is PipelineView => !!x).slice(0, VIEW_LIMIT) : []; } catch { return []; }
}
/** Add or replace by name (case-insensitive); refuses a ninth view. */
export function upsertView(views: PipelineView[], input: unknown): PipelineView[] | null {
  const v = normalizeView(input);
  if (!v) return null;
  const rest = views.filter((x) => x.name.toLowerCase() !== v.name.toLowerCase());
  if (rest.length >= VIEW_LIMIT) return null;
  return [...rest, v];
}
export const removeView = (views: PipelineView[], name: string) => views.filter((v) => v.name !== name);

// ---- tracker-csv.mjs: the tracker rows as CSV, upstream's columns, formula-escaped, with a BOM for Excel ----
const COLUMNS: { name: string; read: (r: Application) => string | number; optional?: boolean }[] = [
  // upstream's id is the tracker #: the report number once the row has one, else the row's own id.
  { name: "id", read: (r) => (typeof r.reportNum === "number" ? r.reportNum : r.id) },
  { name: "date", read: (r) => r.discoveredAt ?? "" },
  { name: "company", read: (r) => r.company },
  { name: "role", read: (r) => r.role },
  { name: "score", read: (r) => (typeof r.score === "number" ? r.score : "") },
  { name: "status", read: (r) => STATE_LABEL[r.state] ?? r.state },
  { name: "via", read: (r) => r.summary?.via ?? "", optional: true },
  { name: "url", read: (r) => r.url ?? "", optional: true },
  { name: "pdf", read: (r) => (r.cvPdfAt ? "yes" : "no") },
  { name: "report", read: (r) => (r.report ? (typeof r.reportNum === "number" ? reportStem(r.reportNum, r.company, r.discoveredAt ?? "") + ".md" : "on the row") : "") },
  { name: "notes", read: (r) => r.notes ?? "" },
];
/** A leading `'` stops a spreadsheet from running the cell as a formula. */
export function csvField(value: unknown): string {
  const text = String(value ?? "");
  const cell = /^'*[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}
export function trackerCsv(rows: Application[]): string {
  const columns = COLUMNS.filter((c) => !c.optional || rows.some((r) => String(c.read(r)) !== ""));
  const lines = [columns.map((c) => c.name).join(",")];
  for (const r of rows) lines.push(columns.map((c) => csvField(c.read(r))).join(","));
  return `﻿${lines.join("\n")}\n`;
}
export function trackerCsvFilename(tab: string, now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `career-ops-${tab.toLowerCase()}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
}

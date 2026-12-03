import type { Application, StatusEvent, Touch } from "./types";
import { STAGES, STAGE_RANK, isBestFit, isExit, stageOf, type Stage, type ApplicationState, REJECT_PATTERNS, type RejectPattern } from "./stages";
import { daysBetween } from "./cadence";

// The Dashboard's three questions (docs/UX_RECOMMENDATION.md §4.3), computed the way
// career-ops' stats.mjs / funnel-velocity.mjs compute them: "ever reached" counts from the
// ledger, medians that exclude the still-waiting and say so.

/** The highest stage a row ever reached: its ledger, else its current state. */
export function highestStage(app: Application, events: StatusEvent[]): Stage {
  let best: Stage = "discovered";
  const consider = (s: ApplicationState) => { const st = stageOf(s); if (st && STAGE_RANK[st] > STAGE_RANK[best]) best = st; };
  consider(app.state);
  for (const e of events) if (e.applicationId === app.id) { consider(e.to); if (e.from) consider(e.from); }
  if (app.appliedAt && STAGE_RANK[best] < STAGE_RANK.applied) best = "applied";
  return best;
}

export interface FunnelCounts {
  byStage: Record<Stage, number>;
  bestFit: number;
  exits: { rejected: number; discarded: number; skip: number };
}

export function funnelCounts(apps: Application[], events: StatusEvent[]): FunnelCounts {
  const byStage = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  const exits = { rejected: 0, discarded: 0, skip: 0 };
  let bestFit = 0;
  for (const a of apps) {
    // SKIP rows never enter the funnel past discovery (career-ops rule).
    byStage.discovered += 1;
    if (a.state === "skip") { exits.skip += 1; continue; }
    const top = highestStage(a, events);
    for (const s of STAGES) if (STAGE_RANK[s] <= STAGE_RANK[top] && s !== "discovered") byStage[s] += 1;
    if (isBestFit(a.score)) bestFit += 1;
    if (a.state === "rejected") exits.rejected += 1;
    if (a.state === "discarded") exits.discarded += 1;
  }
  return { byStage, bestFit, exits };
}

export type Calibration = "above" | "within" | "below" | null;

export interface Rate {
  key: string;
  label: string;
  /** Laurent's formula, in words. */
  formula: string;
  numerator: number;
  denominator: number;
  pct: number | null;
  /** Candidate-side market range, where one exists (templates/benchmarks.yml). */
  benchmark?: { range: [number, number]; source: string; year: number } | null;
  calibration: Calibration;
  /** Whether "below" is a bad thing for this rate. */
  lowerIsWorse: boolean;
  secondary?: { label: string; numerator: number; denominator: number; pct: number | null };
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);
const classify = (p: number | null, range?: [number, number] | null): Calibration => {
  if (p === null || !range) return null;
  if (p < range[0]) return "below";
  if (p > range[1]) return "above";
  return "within";
};

export const BENCHMARKS = {
  response_rate: { range: [2, 13] as [number, number], source: "HiringThing 2025–2026; scale.jobs 2025", year: 2025 },
  application_to_interview: { range: [2, 4] as [number, number], source: "HiringThing / resutrack 2026 aggregate", year: 2026 },
  days_first_response: { range: [5, 14] as [number, number], typical: 7, source: "recruiter-survey midpoint (estimate)", year: 2025 },
  days_interview_to_offer: { range: [20, 28] as [number, number], typical: 24, source: "NACE Recruiting Benchmarks (2019 — directional only)", year: 2019 },
};

export function conversionRates(counts: FunnelCounts, touches: Touch[]): Rate[] {
  const { byStage, bestFit } = counts;
  const outreachSent = touches.filter((t) => t.direction === "out").length;
  const replies = touches.filter((t) => t.direction === "in").length;
  const r = (key: string, label: string, formula: string, n: number, d: number, extra: Partial<Rate> = {}): Rate => {
    const p = pct(n, d);
    const bench = extra.benchmark ?? null;
    return { key, label, formula, numerator: n, denominator: d, pct: p, benchmark: bench, calibration: classify(p, bench?.range), lowerIsWorse: true, ...extra };
  };
  return [
    r("best-fit", "Best-fit jobs", "evaluated with score ≥ 4.0 ÷ discovered", bestFit, byStage.discovered, { lowerIsWorse: false }),
    r("best-fit-applied", "Best-fit applied", "tailored applications ÷ best-fit", byStage.applied, bestFit),
    r("human-replied", "Human replied", "outreach messages sent ÷ best-fit", outreachSent, bestFit, {
      lowerIsWorse: true,
      secondary: { label: "replies ÷ messages sent", numerator: replies, denominator: outreachSent, pct: pct(replies, outreachSent) },
    }),
    r("interviewed", "Interviewed", "interviews ÷ applications", byStage.interview, byStage.applied, { benchmark: BENCHMARKS.application_to_interview }),
    r("offered", "Offered", "offers ÷ applications", byStage.offer, byStage.applied),
  ];
}

// ---- Velocity ----
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const p75 = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.75))]; };
const HOP_MIN_N = 3;

export interface Hop {
  key: string;
  label: string;
  from: Stage;
  to: Stage;
  n: number;
  median: number | null;
  p75: number | null;
  /** Rows that reached `from` and are still waiting — excluded from the median, said out loud. */
  waiting: number;
  insufficient: boolean;
  benchmark: { range: [number, number]; typical: number; source: string; year: number } | null;
}

/** Days between a row's first observation of `from` and its first observation of `to`; 0-day hops are catch-up entries and are skipped. */
export function velocity(apps: Application[], events: StatusEvent[], today: string): Hop[] {
  const firstAt = new Map<string, Partial<Record<Stage, string>>>();
  for (const a of apps) {
    const m: Partial<Record<Stage, string>> = {};
    const mine = events.filter((e) => e.applicationId === a.id).sort((x, y) => x.at.localeCompare(y.at));
    for (const e of mine) { const st = stageOf(e.to); if (st && !m[st]) m[st] = e.at; }
    if (a.appliedAt && !m.applied) m.applied = a.appliedAt;
    const cur = stageOf(a.state); if (cur && !m[cur]) m[cur] = a.stateAt;
    firstAt.set(a.id, m);
  }
  const hop = (key: string, label: string, from: Stage, to: Stage, benchmark: Hop["benchmark"]): Hop => {
    const days: number[] = []; let waiting = 0;
    for (const a of apps) {
      const m = firstAt.get(a.id)!;
      const start = m[from]; if (!start) continue;
      const end = m[to];
      if (end) { const d = daysBetween(start, end); if (d > 0) days.push(d); }
      else if (!isExit(a.state) && STAGE_RANK[stageOf(a.state) ?? "discovered"] < STAGE_RANK[to]) waiting += 1;
    }
    return { key, label, from, to, n: days.length, median: days.length >= HOP_MIN_N ? median(days) : null, p75: days.length >= HOP_MIN_N ? p75(days) : null, waiting, insufficient: days.length < HOP_MIN_N, benchmark };
  };
  void today;
  return [
    hop("first-response", "Lead time to first response", "applied", "responded", BENCHMARKS.days_first_response),
    hop("first-interview", "Lead time to first interview", "applied", "interview", null),
    hop("interview-offer", "Interview to offer", "interview", "offer", BENCHMARKS.days_interview_to_offer),
  ];
}

// ---- Defects ----
export interface DefectRow { key: RejectPattern; label: string; looksLike: string; n: number; share: number; seed: boolean }

/** The member's own reject-pattern distribution; the community seed until they have five rejections with a pattern. */
export function defects(apps: Application[]): { rows: DefectRow[]; seed: boolean; total: number } {
  const rejected = apps.filter((a) => (a.state === "rejected" || a.state === "skip" || a.state === "discarded") && a.rejectPattern);
  const seed = rejected.length < 5;
  if (seed) {
    return { seed, total: 740, rows: REJECT_PATTERNS.map((p) => ({ key: p.key, label: p.label, looksLike: p.looksLike, n: Math.round(p.seedShare * 740), share: p.seedShare, seed: true })) };
  }
  const total = apps.length;
  const rows = REJECT_PATTERNS.map((p) => { const n = rejected.filter((a) => a.rejectPattern === p.key).length; return { key: p.key, label: p.label, looksLike: p.looksLike, n, share: total ? n / total : 0, seed: false }; })
    .sort((a, b) => b.n - a.n);
  return { seed, total, rows };
}

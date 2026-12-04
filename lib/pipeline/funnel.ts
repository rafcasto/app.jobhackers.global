import type { Application, StatusEvent } from "./types";
import { FUNNEL_STAGES, FUNNEL_RANK, funnelRank, isBestFit, isExit, isDiscardReason, stageOf, DISCARD_REASONS, type DiscardReason, type FunnelStage } from "./stages";
import { daysBetween } from "./cadence";

// The Dashboard, computed the way career-ops computes it: the cumulative funnel from stats.mjs /
// funnel-stages.mjs (everX = reached X or beyond, ever, read through the ledger), the three rates
// relative to everApplied, velocity medians that exclude the still-waiting and say so
// (funnel-velocity.mjs), and the discard-reason tally from analyze-patterns.mjs.

/** The highest funnel rank a row ever reached — its ledger folded with its current state (recoverFunnelStages). SKIP rows stay out. */
export function highestRank(app: Application, events: StatusEvent[]): number {
  if (app.state === "skip") return 0;
  let best = funnelRank(app.state);
  for (const e of events) if (e.applicationId === app.id) best = Math.max(best, funnelRank(e.to), funnelRank(e.from));
  if (app.appliedAt && best < 1) best = 1;
  return best;
}

export interface FunnelCounts {
  /** Before the funnel. */
  inbox: number;
  evaluated: number;
  bestFit: number;
  /** everApplied, everResponded, … — one per funnel stage, cumulative. */
  ever: Record<FunnelStage, number>;
  exits: { rejected: number; discarded: number; skip: number };
  /** Fewer than ten applications — the rates are noise (stats.mjs smallSample). */
  smallSample: boolean;
}

export function funnelCounts(apps: Application[], events: StatusEvent[]): FunnelCounts {
  const ever = Object.fromEntries(FUNNEL_STAGES.map((s) => [s, 0])) as Record<FunnelStage, number>;
  const exits = { rejected: 0, discarded: 0, skip: 0 };
  let inbox = 0, evaluated = 0, bestFit = 0;
  for (const a of apps) {
    if (a.state === "skip") { exits.skip += 1; continue; }
    if (a.state === "rejected") exits.rejected += 1;
    if (a.state === "discarded") exits.discarded += 1;
    if (a.state === "discovered") inbox += 1;
    if (stageOf(a.state) === "evaluated") evaluated += 1;
    if (isBestFit(a.score)) bestFit += 1;
    const rank = highestRank(a, events);
    for (const s of FUNNEL_STAGES) if (rank >= FUNNEL_RANK[s]) ever[s] += 1;
  }
  return { inbox, evaluated, bestFit, ever, exits, smallSample: ever.applied < 10 };
}

export type Calibration = "above" | "within" | "below" | null;

export interface Rate {
  key: "response" | "interview" | "offer";
  label: string;
  formula: string;
  numerator: number;
  denominator: number;
  pct: number | null;
  /** Candidate-side market range, where one exists (templates/benchmarks.yml). */
  benchmark: { range: [number, number]; source: string; year: number; caveat: string } | null;
  calibration: Calibration;
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);
const classify = (p: number | null, range?: [number, number] | null): Calibration => {
  if (p === null || !range) return null;
  if (p < range[0]) return "below";
  if (p > range[1]) return "above";
  return "within";
};

/** templates/benchmarks.yml — candidate-side, mostly US, directional. */
export const BENCHMARKS = {
  response_rate: { range: [2, 13] as [number, number], typical: 3, source: "HiringThing 2025–2026; scale.jobs 2025", year: 2025, caveat: "Mass-application platform data; hand-targeted applications should beat this." },
  application_to_interview: { range: [2, 4] as [number, number], typical: 3, source: "HiringThing / resutrack 2026 aggregate", year: 2026, caveat: "Mass-application platform data; hand-targeted applications should beat this." },
  days_first_response: { range: [5, 14] as [number, number], typical: 7, source: "recruiter-survey midpoint (estimate)", year: 2025, caveat: "Among applications that got a response at all." },
  days_interview_to_offer: { range: [20, 28] as [number, number], typical: 24, source: "NACE Recruiting Benchmarks (2019 — directional only)", year: 2019, caveat: "Old data; order of magnitude." },
};

/** stats.mjs computeFunnel: responseRate, interviewRate, offerRate, each over everApplied. */
export function conversionRates(counts: FunnelCounts): Rate[] {
  const { ever } = counts;
  const r = (key: Rate["key"], label: string, formula: string, n: number, bench: Rate["benchmark"]): Rate => {
    const p = pct(n, ever.applied);
    return { key, label, formula, numerator: n, denominator: ever.applied, pct: p, benchmark: bench, calibration: classify(p, bench?.range) };
  };
  return [
    r("response", "Response rate", "ever responded ÷ ever applied — a rejection counts as a response", ever.responded, BENCHMARKS.response_rate),
    r("interview", "Interview rate", "ever interviewed ÷ ever applied", ever.interview, BENCHMARKS.application_to_interview),
    r("offer", "Offer rate", "ever offered ÷ ever applied", ever.offer, null),
  ];
}

// ---- Velocity (funnel-velocity.mjs) ----
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const p75 = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.75))]; };
const HOP_MIN_N = 3;

export interface Hop {
  key: string;
  label: string;
  from: FunnelStage;
  to: FunnelStage;
  n: number;
  median: number | null;
  p75: number | null;
  /** Rows that reached `from` and are still waiting — excluded from the median, said out loud. */
  waiting: number;
  insufficient: boolean;
  benchmark: { range: [number, number]; typical: number; source: string; year: number } | null;
}

/** Days between a row's first observation of `from` and its first observation of `to`; 0-day hops are catch-up entries and are skipped. */
export function velocity(apps: Application[], events: StatusEvent[]): Hop[] {
  const firstAt = new Map<string, Partial<Record<FunnelStage, string>>>();
  const asFunnel = (s: string | null): FunnelStage | null => (s && (FUNNEL_STAGES as readonly string[]).includes(s) ? (s as FunnelStage) : s === "rejected" ? "responded" : null);
  for (const a of apps) {
    const m: Partial<Record<FunnelStage, string>> = {};
    const mine = events.filter((e) => e.applicationId === a.id).sort((x, y) => x.at.localeCompare(y.at));
    for (const e of mine) { const st = asFunnel(e.to); if (st && !m[st]) m[st] = e.at; }
    if (a.appliedAt && !m.applied) m.applied = a.appliedAt;
    const cur = asFunnel(a.state); if (cur && !m[cur]) m[cur] = a.stateAt;
    firstAt.set(a.id, m);
  }
  const hop = (key: string, label: string, from: FunnelStage, to: FunnelStage, benchmark: Hop["benchmark"]): Hop => {
    const days: number[] = []; let waiting = 0;
    for (const a of apps) {
      const m = firstAt.get(a.id)!;
      const start = m[from]; if (!start) continue;
      const end = m[to];
      if (end) { const d = daysBetween(start, end); if (d > 0) days.push(d); }
      else if (!isExit(a.state) && funnelRank(a.state) < FUNNEL_RANK[to]) waiting += 1;
    }
    return { key, label, from, to, n: days.length, median: days.length >= HOP_MIN_N ? median(days) : null, p75: days.length >= HOP_MIN_N ? p75(days) : null, waiting, insufficient: days.length < HOP_MIN_N, benchmark };
  };
  return [
    hop("first-response", "Lead time to first response", "applied", "responded", BENCHMARKS.days_first_response),
    hop("first-interview", "Lead time to first interview", "applied", "interview", null),
    hop("interview-offer", "Interview to offer", "interview", "offer", BENCHMARKS.days_interview_to_offer),
  ];
}

// ---- Discard reasons (analyze-patterns.mjs) — the member's own data, canonical ids counted, nothing seeded ----
export interface DiscardRow { id: DiscardReason; label: string; when: string; n: number; share: number }

export function discardTally(apps: Application[]): { rows: DiscardRow[]; total: number; other: number } {
  const left = apps.filter((a) => isExit(a.state));
  const counted = left.filter((a) => isDiscardReason(a.discardReason));
  const other = left.length - counted.length;
  const rows = DISCARD_REASONS.map((r) => { const n = counted.filter((a) => a.discardReason === r.id).length; return { id: r.id, label: r.label, when: r.when, n, share: counted.length ? n / counted.length : 0 }; })
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  return { rows, total: counted.length, other };
}

import type { Application, StatusEvent } from "./types";
import { STATE_LABEL, type ApplicationState } from "./stages";
import { canonicalizeArchetype, computeStatsMetrics, formatMoney, generateInsights } from "../analytics/careerops/analytics-metrics.mjs";
import { buildPipelineSankey, layoutSankey } from "../analytics/careerops/pipeline-sankey.mjs";
import { atsVendorOf } from "../discover/careerops/upstream/ats-vendor.mjs";

// career-ops' web Analytics on the app's rows. The metrics (computeStatsMetrics, generateInsights) and the Sankey
// (buildPipelineSankey, layoutSankey) are upstream's modules, vendored verbatim (lib/analytics/careerops); this file
// only maps rows onto their inputs. The Insights view's pure pieces are ported from analyze-patterns.mjs: the outcome
// classes, outcome rates per archetype family, the score-threshold rule and the ATS-vendor advance rates.

const tracked = (apps: Application[]) => apps.filter((a) => a.state !== "discovered");

/** The location a row names: the scan's "Location:" note, or the posting's "Location:" line. */
export function locationOf(a: Application): string {
  const m = (a.notes ?? "").match(/^Location:\s*(.+)$/m) ?? (a.jd ?? "").slice(0, 2000).match(/^Location:\s*(.+)$/m);
  return m ? m[1].trim() : "";
}
const WORK_MODE: Record<string, string> = { full: "Remote", hybrid: "Hybrid", onsite: "On-site" };

/** A USD figure the advertised comp states (upstream reads only USD pay), as the top of the range. */
export function usdPayMax(comp: string | null | undefined): number | null {
  const s = String(comp ?? "");
  if (!/\$|\bUSD\b/i.test(s) || /\b(CAD|AUD|NZD|SGD|HKD)\b|C\$|A\$|NZ\$/.test(s)) return null;
  const nums = [...s.matchAll(/(\d{1,3}(?:[,.]\d{3})+|\d+(?:\.\d+)?)\s*([kK])?/g)].map((m) => {
    const n = Number(m[1].replace(/[,.](?=\d{3}\b)/g, ""));
    return m[2] ? n * 1000 : n;
  }).filter((n) => n >= 10_000 && n < 2_000_000);
  return nums.length ? Math.max(...nums) : null;
}

/** Upstream's AnalyticsApplication fields, from the app's rows. */
export function metricsRows(apps: Application[]) {
  return tracked(apps).map((a) => {
    const pay = usdPayMax(a.summary?.advertised_comp);
    return { role: a.role, score: a.score ?? null, archetype: a.summary?.archetype ?? "", workMode: WORK_MODE[a.summary?.remote ?? ""] ?? "", location: locationOf(a), payMax: pay ?? undefined, paySource: pay ? "POSTED" : undefined };
  });
}

export type StatsMetrics = ReturnType<typeof computeStatsMetrics>;
export function statsMetrics(apps: Application[]): { metrics: StatsMetrics; insights: string[] } {
  const metrics = computeStatsMetrics(metricsRows(apps));
  return { metrics, insights: generateInsights(metrics) as string[] };
}
export { formatMoney };

/** The Sankey graph and its layout: upstream numbers rows; the app's ids map to 1…n. */
export function sankey(apps: Application[], events: StatusEvent[], size = { width: 920, height: 440 }) {
  const rows = tracked(apps);
  const num = new Map(rows.map((a, i) => [a.id, i + 1]));
  const graph = buildPipelineSankey(rows.map((a) => ({ n: String(num.get(a.id)), status: STATE_LABEL[a.state] })), events.filter((e) => num.has(e.applicationId)).map((e) => ({ num: num.get(e.applicationId)!, from: e.from ? STATE_LABEL[e.from] : "", to: STATE_LABEL[e.to] })));
  const layout = layoutSankey(graph, { ...size, padding: { top: 24, right: 188, bottom: 24, left: 100 } });
  return { graph, layout };
}

// ---- analyze-patterns.mjs, the pure parts ----
export type Outcome = "positive" | "awaiting" | "negative" | "discarded" | "self_filtered" | "pending";
export function classifyOutcome(s: ApplicationState): Outcome {
  if (s === "hired" || s === "interview" || s === "offer" || s === "responded" || s === "assessment") return "positive";
  if (s === "applied") return "awaiting";
  if (s === "rejected") return "negative";
  if (s === "discarded") return "discarded";
  if (s === "skip") return "self_filtered";
  return "pending";
}
const MIN_DECIDED_FOR_RECOMMENDATION = 2;
const MIN_POSITIVE_SCORES_FOR_THRESHOLD = 3;
export const MIN_VENDOR_N = 8;
const VENDOR_ANALYSIS_SCOPE = ["greenhouse", "lever", "ashby", "workday", "icims"];
const SUBMITTED: ApplicationState[] = ["applied", "responded", "assessment", "interview", "offer", "hired", "rejected"];
const ADVANCED: ApplicationState[] = ["responded", "assessment", "interview", "offer", "hired"];

export interface SegmentRow { label: string; total: number; positive: number; negative: number; awaiting: number; submitted: number; decided: number; conversionRate: number; decidedRate: number | null }
export function segments(apps: Application[]): SegmentRow[] {
  const map = new Map<string, { total: number; positive: number; negative: number; awaiting: number }>();
  for (const a of tracked(apps)) {
    const k = canonicalizeArchetype(a.summary?.archetype ?? "") as string;
    const row = map.get(k) ?? { total: 0, positive: 0, negative: 0, awaiting: 0 };
    row.total++;
    const o = classifyOutcome(a.state);
    if (o === "positive" || o === "negative" || o === "awaiting") row[o]++;
    map.set(k, row);
  }
  return [...map.entries()].map(([label, d]) => {
    const submitted = d.positive + d.negative + d.awaiting, decided = d.positive + d.negative;
    return { label, ...d, submitted, decided, conversionRate: submitted > 0 ? Math.round((d.positive / submitted) * 100) : 0, decidedRate: decided > 0 ? Math.round((d.positive / decided) * 100) : null };
  }).sort((a, b) => b.total - a.total);
}
export const bestDecidedSegment = (rows: SegmentRow[]) => rows.filter((r) => r.decided >= MIN_DECIDED_FOR_RECOMMENDATION && (r.decidedRate ?? 0) > 0).sort((a, b) => b.decidedRate! - a.decidedRate! || b.decided - a.decided)[0] ?? null;
export const worstDecidedSegment = (rows: SegmentRow[]) => rows.filter((r) => r.positive === 0 && r.decided >= MIN_DECIDED_FOR_RECOMMENDATION).sort((a, b) => b.decided - a.decided)[0] ?? null;

/** Score floor from decided outcomes — a recommendation only when enough positives carry a score and a rejection scored below them. */
export function scoreThresholdFrom(positiveScoresRaw: number[], negativeScoresRaw: number[]) {
  const positive = positiveScoresRaw.filter((s) => s > 0), negative = negativeScoresRaw.filter((s) => s > 0);
  const min = positive.length > 0 ? Math.min(...positive) : 0;
  const rejectedBelow = negative.filter((s) => s < min).length;
  const sufficient = positive.length >= MIN_POSITIVE_SCORES_FOR_THRESHOLD;
  const prescribe = sufficient && rejectedBelow > 0;
  let reasoning: string;
  if (positive.length === 0) reasoning = "No positive outcome carries a score yet.";
  else if (!sufficient) reasoning = `Lowest score among positive outcomes so far is ${min}, but only ${positive.length} positive outcome(s) carry a score (${MIN_POSITIVE_SCORES_FOR_THRESHOLD} needed before this is a threshold).`;
  else if (!prescribe) reasoning = `Lowest score among ${positive.length} positive outcomes is ${min}, but no rejected application scored below it — nothing shows that lower scores fail.`;
  else reasoning = `None of the ${positive.length} positive outcomes scored below ${min}, and ${rejectedBelow} rejected application(s) did.`;
  return { recommended: prescribe ? Math.floor(min * 10) / 10 : null, observedMinimum: min > 0 ? min : null, sampleSize: positive.length, sufficientSample: sufficient, rejectedBelow, reasoning };
}
export function scoreThreshold(apps: Application[]) {
  const scored = tracked(apps).filter((a) => typeof a.score === "number");
  return scoreThresholdFrom(scored.filter((a) => classifyOutcome(a.state) === "positive").map((a) => a.score!), scored.filter((a) => a.state === "rejected").map((a) => a.score!));
}

/** Advance rate per ATS vendor among submitted applications; no rate under MIN_VENDOR_N. */
export function vendorRates(apps: Application[]) {
  const submitted = tracked(apps).filter((a) => SUBMITTED.includes(a.state));
  const by = new Map<string, { total: number; advanced: number }>();
  let identified = 0;
  for (const a of submitted) {
    const v = atsVendorOf(a.url ?? "") as string | null;
    if (!v || !VENDOR_ANALYSIS_SCOPE.includes(v)) continue;
    identified++;
    const row = by.get(v) ?? { total: 0, advanced: 0 };
    row.total++;
    if (ADVANCED.includes(a.state)) row.advanced++;
    by.set(v, row);
  }
  return {
    submitted: submitted.length, identified, pct: submitted.length ? Math.round((identified / submitted.length) * 100) : 0,
    rows: [...by.entries()].map(([vendor, d]) => ({ vendor, ...d, advanceRate: d.total >= MIN_VENDOR_N ? Math.round((d.advanced / d.total) * 100) : null })).sort((a, b) => b.total - a.total),
  };
}

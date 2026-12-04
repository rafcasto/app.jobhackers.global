import { isDiscardReason, type DiscardReason } from "./stages";

// The Machine Summary an evaluation ends with — the report contract the `evaluate` mode is told to
// honour (app/api/modes/route.ts), in career-ops' shape. The tracker row is built from it.
export interface MachineSummary {
  company: string; role: string; score: number | null; final_decision: string; archetype: string; seniority: string; remote: string; risk_level: string; hard_stop: boolean;
  /** Canonical ids from templates/discard-reasons.yml; anything else the model wrote lands in `other_reasons`. */
  discard_reasons: DiscardReason[];
  other_reasons: string[];
}

export function parseMachineSummary(report: string): MachineSummary | null {
  const m = report.match(/## Machine Summary\s*```(?:yaml)?\s*([\s\S]*?)```/i);
  if (!m) return null;
  const kv: Record<string, string> = {};
  const lists: Record<string, string[]> = {};
  let listKey: string | null = null;
  for (const l of m[1].split("\n")) {
    const item = l.match(/^\s+-\s*(.+)$/);
    if (item && listKey) { lists[listKey].push(item[1].trim().replace(/^["']|["']$/g, "")); continue; }
    const mm = l.match(/^\s*([a-z_]+)\s*:\s*(.*)$/i);
    if (!mm) continue;
    const key = mm[1], val = mm[2].trim();
    const inline = val.match(/^\[(.*)\]$/);
    if (inline) { lists[key] = inline[1].split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean); listKey = null; continue; }
    if (val === "") { lists[key] = []; listKey = key; continue; }
    kv[key] = val.replace(/^["']|["']$/g, ""); listKey = null;
  }
  const score = Number(kv.score);
  const reasons = (lists.discard_reasons ?? []).map((r) => r.split(":")[0].trim().toLowerCase().replace(/[\s-]+/g, "_"));
  return {
    company: kv.company ?? "", role: kv.role ?? "", score: Number.isFinite(score) ? Math.round(score * 10) / 10 : null,
    final_decision: kv.final_decision ?? "", archetype: kv.archetype ?? "", seniority: kv.seniority ?? "", remote: kv.remote ?? "",
    risk_level: kv.risk_level ?? "", hard_stop: /^true$/i.test(kv.hard_stop ?? ""),
    discard_reasons: reasons.filter(isDiscardReason),
    other_reasons: reasons.filter((r) => !isDiscardReason(r)),
  };
}

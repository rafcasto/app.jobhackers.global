import { RELOCATION_TABLE, computeRelocationAdjustment, matchJurisdiction } from "./careerops/relocation.mjs";
import { compensationCurrency, compensationPeriod, parseAnnualCompensation } from "./careerops/salary-text.mjs";

// career-ops' Block G Signal 17 (modes/oferta-signals/17-relocation-purchasing-power.md): `salary-gap.mjs --relocation`
// against templates/jurisdiction-relocation-tax.yml. The model cannot run the script, so the app runs upstream's own
// engine (vendored verbatim, lib/pipeline/careerops/relocation.mjs) once the report is written, from the report's
// Machine Summary (`posting_location`, `advertised_comp`) and the profile's location — and writes what the signal file
// says to write: the 📍 note in Block G, the Risk Summary row and `risk_summary.relocation_purchasing_power`.
//
// Gate (as the signal states it): a stated posting location, a home location, and an annual gross. An explicitly annual
// figure, or a period-less one at annual scale (≥ 10,000 — relocationForApplication's rule), passes. Monthly and hourly
// figures are not annualised here (the hourly rule needs the JD's weekly hours) → not evaluated, which the signal allows.

export type RelocationResult =
  | { ok: true; grossAnnual: number; taxYear: number | null; home: Side; dest: Side; takeHomeDeltaAbs: number; takeHomeDeltaPct: number; limitations: string }
  | { ok: false; reason: string };
interface Side { jurisdiction: string; federalTax: number; subnationalTax: number; totalTax: number; takeHome: number; effectiveRate: number }

export interface RelocationInputs { postingLocation: string | null; advertisedComp: string | null; homeLocation: string | null }

/** null = the gate did not hold (say nothing); otherwise the engine's own result. */
export function relocationFor({ postingLocation, advertisedComp, homeLocation }: RelocationInputs): RelocationResult | null {
  if (!postingLocation?.trim() || !homeLocation?.trim() || !advertisedComp?.trim()) return null;
  const period = compensationPeriod(advertisedComp);
  if (period && period !== "annual") return null;
  const gross = parseAnnualCompensation(advertisedComp)?.mid ?? null;
  if (!(typeof gross === "number" && gross > 0)) return null;
  if (period === null && !(gross >= 10000)) return null;
  const currency = compensationCurrency(advertisedComp) || null;
  const homeCode = matchJurisdiction(homeLocation, RELOCATION_TABLE);
  const destCode = matchJurisdiction(postingLocation, RELOCATION_TABLE);
  // Upstream's JSDoc types a code as string; null is its "no match" and the engine handles it (→ no-jurisdiction-match).
  const engine = computeRelocationAdjustment as (p: Record<string, unknown>) => RelocationResult;
  return engine({ grossAnnual: gross, homeCode, destCode, jurisdictions: RELOCATION_TABLE, currency: currency ?? undefined });
}

const money = (n: number) => `${Math.round(n).toLocaleString("en-US")}`;
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`;

/** The signal file's note, filled with the engine's numbers. */
export function relocationNote(r: Extract<RelocationResult, { ok: true }>, currency: string): string {
  return `> 📍 **Relocation purchasing-power note:** At ${currency} ${money(r.grossAnnual)}, modeled take-home in ${r.home.jurisdiction} is ~${currency} ${money(r.home.takeHome)} vs. ~${currency} ${money(r.dest.takeHome)} in ${r.dest.jurisdiction} (${signed(r.takeHomeDeltaPct)}% difference at the same gross) — federal + provincial/state tax brackets only; no basic personal amount, credits, CPP/EI, surtaxes, or cost-of-living adjustment modeled. Not financial or tax advice — a data point for your own judgment, not a verdict on this offer.`;
}

function setRiskRow(report: string, cell: string): string {
  return report.replace(/^\|[ \t]*Relocation purchasing power[ \t]*\|[^\n]*$/im, () => `| Relocation purchasing power | ${cell} |`);
}
function setSummaryValue(report: string, value: string): string {
  return report.replace(/^([ \t]*relocation_purchasing_power:[ \t]*)[^\n]*$/m, (_m, lead: string) => `${lead}"${value}"`);
}

/** Apply Signal 17 to a finished report. Unchanged when the gate does not hold or the comparison does not apply. */
export function insertRelocation(report: string, inputs: RelocationInputs): string {
  const r = relocationFor(inputs);
  if (!r) return report;
  if (!r.ok) {
    // Only `no-jurisdiction-match` has its own wording; every other reason stays `— not evaluated`, as the model wrote it.
    if (r.reason !== "no-jurisdiction-match") return report;
    return setSummaryValue(setRiskRow(report, "— no jurisdiction match"), "no_jurisdiction_match");
  }
  const currency = (compensationCurrency(inputs.advertisedComp ?? "") || "").toUpperCase();
  let out = report;
  const note = relocationNote(r, currency);
  const verdict = out.search(/^##[ \t]+Verdict \(lead\)/im);
  if (!out.includes("Relocation purchasing-power note") && verdict !== -1) out = `${out.slice(0, verdict).replace(/\s+$/, "")}\n\n${note}\n\n${out.slice(verdict)}`;
  out = setRiskRow(out, `ℹ️ ${r.home.jurisdiction} ~${currency} ${money(r.home.takeHome)} vs ${r.dest.jurisdiction} ~${currency} ${money(r.dest.takeHome)}`);
  return setSummaryValue(out, "computed");
}

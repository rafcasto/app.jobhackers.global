// How the admin's Usage & cost view words and shapes the ledger report.

const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usd4 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Always two decimals, so a column of costs lines up; a real cost under a cent never reads as zero. */
export const money = (n: number) => (n > 0 && n < 0.01 ? "<$0.01" : usd2.format(n));
/** Four decimals: the cost of one call, or a row's exact figure. */
export const moneyExact = (n: number) => usd4.format(n);

export function shareLabel(part: number, total: number): string {
  if (part <= 0 || total <= 0) return "0%";
  const pct = (part / total) * 100;
  return pct < 1 ? "<1%" : `${Math.round(pct)}%`;
}

export const tokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}k` : String(n));

export interface DayCost { day: string; calls: number; costUsd: number }

/**
 * Every UTC day of the window, days without a call as zero, so the chart's time axis is even. A truncated report holds
 * only the newest rows: it starts at the first day read, because the days before it are unknown rather than free.
 */
export function fillDays(report: { from: string; to: string; truncated: boolean; byDay: DayCost[] }): DayCost[] {
  const byDay = new Map(report.byDay.map((d) => [d.day, d]));
  const first = report.truncated && report.byDay.length ? report.byDay[0].day : report.from.slice(0, 10), last = report.to.slice(0, 10);
  const out: DayCost[] = [];
  for (let t = Date.parse(first); t <= Date.parse(last); t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push(byDay.get(day) ?? { day, calls: 0, costUsd: 0 });
  }
  return out;
}

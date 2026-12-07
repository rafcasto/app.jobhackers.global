import type { Application } from "./types";

// career-ops' web Compare (web/src/lib/pipeline-compare.mjs): up to three applications side by side — the header
// facts, then the rows of each report's first two-column table (Block A, the Role Summary), aligned by label.

export const COMPARE_MAX = 3;

/** Distinct ids from `?ids=a,b,c`, in order, capped at COMPARE_MAX. */
export function compareIds(raw: string | null | undefined): string[] {
  return [...new Set(String(raw ?? "").split(",").map((p) => p.trim()).filter(Boolean))].slice(0, COMPARE_MAX);
}

/** The field/value rows of the first two-column table in a report (summaryFields). Fences are skipped. */
export function summaryFields(report: string | null | undefined): { label: string; value: string }[] {
  const strip = (s: string) => s.replace(/\*\*/g, "").trim();
  const lines = String(report ?? "").split("\n");
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^(`{3,}|~{3,})/.test(l)) { fenced = !fenced; continue; }
    if (fenced || !l.startsWith("|")) continue;
    const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    const header = cells(l);
    if (header.length !== 2 || !/^\|?\s*:?-{3,}/.test(lines[i + 1]?.trim() ?? "")) continue;
    const rows: { label: string; value: string }[] = [];
    for (let j = i + 2; j < lines.length && lines[j].trim().startsWith("|"); j++) {
      const [label, value] = cells(lines[j]);
      if (label && strip(label)) rows.push({ label: strip(label), value: strip(value ?? "") });
    }
    return rows;
  }
  return [];
}

/** The rows the Compare table shows: every label any report has, in first-seen order. */
export function alignedRows(apps: Application[]): { label: string; values: string[] }[] {
  const per = apps.map((a) => summaryFields(a.report));
  const labels: string[] = [];
  for (const rows of per) for (const r of rows) if (!labels.includes(r.label)) labels.push(r.label);
  return labels.map((label) => ({ label, values: per.map((rows) => rows.find((r) => r.label === label)?.value ?? "—") }));
}

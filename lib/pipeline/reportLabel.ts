// Labels for career-ops' report number (lib/pipeline/reportNum.ts hands the numbers out).

/** `#007` — three digits, zero-padded, longer when it must be. */
export const fmtReportNum = (n: number | null | undefined): string => (typeof n === "number" ? `#${String(n).padStart(3, "0")}` : "");

/** upstream's report filename stem: `{###}-{company-slug}-{YYYY-MM-DD}`. */
export function reportStem(n: number | null | undefined, company: string, date: string): string {
  const slug = company.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "company";
  return `${typeof n === "number" ? String(n).padStart(3, "0") : "000"}-${slug}-${date}`;
}

import type { Application, Touch } from "./types";
import { normCompany } from "./evaluation";
import { companyKey, computePostingChurn, detectReposts } from "./careerops/web/detect-reposts.mjs";

// career-ops' company evidence card (web company-evidence, company-history.mjs computeResponsiveness), over the
// member's tracker: the responsiveness axis, ported in logic — an Applied row is a silent fact once 28 days have passed
// (DEFAULT_SILENCE_WINDOW_DAYS; younger is pending, not silent), a Responded … Rejected row is a responded fact, facts
// older than 365 days are stale and don't decide the label; silent + responded = mixed. The applied date is the one the
// status was set (upstream's status-log basis). The churn axis (step 21): upstream's own detect-reposts.mjs detector and
// computePostingChurn (vendored) over the postings this member's scans and tracker have seen — the discover candidates and
// the rows' URLs stand in for data/scan-history.tsv. A closed posting is a dead listing (upstream's skipped_expired), not a
// repost. No sightings at all → no-scan-data: the check could not run, and the card says so.

const SILENCE_WINDOW_DAYS = 28;
const STALE_AFTER_DAYS = 365;
const RESPONDED = new Set(["responded", "assessment", "interview", "offer", "hired", "rejected"]);
const OUTCOME: Record<string, string> = { responded: "Responded", assessment: "Assessment", interview: "Interview", offer: "Offer", hired: "Hired", rejected: "Rejected" };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export interface Sighting { url: string; company: string; title: string; date: string; closed?: boolean }
export interface CompanyCardPayload { available: boolean; reason: string | null; card: { company: string; responsiveness: { label: string; facts: Record<string, unknown>[] }; postingChurn: { label: string; clusters: { role: string; repostCount: number; daysSpan: number; lastSeen: string }[] } } | null }

/** scan-history.tsv, rebuilt: one row per posting sighting (url, company, title, first-seen day, added / dead). */
export function sightingRows(sightings: Sighting[]) {
  return sightings.flatMap((s) => {
    const date = new Date(`${s.date.slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(date.getTime()) || !s.url ? [] : [{ url: s.url, date, dateStr: s.date.slice(0, 10), portal: "", title: s.title, company: s.company, status: s.closed ? "skipped_expired" : "added", location: "", normCompany: "" }];
  });
}

export function companyCardPayload(apps: Application[], touches: Touch[], company: string, today: string, sightings: Sighting[] = []): CompanyCardPayload {
  const key = normCompany(company);
  if (!key) return { available: false, reason: "no-company", card: null };
  const facts: (Record<string, unknown> & { stale: boolean })[] = [];
  for (const a of apps) {
    if (normCompany(a.company) !== key) continue;
    const num = typeof a.reportNum === "number" ? a.reportNum : undefined;
    if (a.state === "applied") {
      const applied = a.appliedAt || a.stateAt;
      if (!applied || Number.isNaN(Date.parse(applied))) continue;
      const silentDays = days(applied, today);
      if (silentDays < SILENCE_WINDOW_DAYS) continue;
      const followupsSent = touches.filter((t) => t.applicationId === a.id && t.direction === "out" && t.at >= applied).length;
      facts.push({ num, appliedDate: applied, status: "Applied", silentDays, followupsSent, stale: silentDays > STALE_AFTER_DAYS, dateBasis: "status-log" });
    } else if (RESPONDED.has(a.state)) {
      const date = a.stateAt && !Number.isNaN(Date.parse(a.stateAt)) ? a.stateAt : undefined;
      facts.push({ num, outcome: OUTCOME[a.state], stale: date ? days(date, today) > STALE_AFTER_DAYS : false, ...(date ? { date } : {}), ...(a.state === "rejected" ? { note: "a rejection is an answer" } : {}) });
    }
  }
  const active = facts.filter((f) => !f.stale);
  const silent = active.some((f) => "silentDays" in f), responded = active.some((f) => "outcome" in f);
  const label = silent && responded ? "mixed" : silent ? "silent-on-you" : responded ? "responded-before" : "no-history";
  const rows = sightingRows(sightings);
  const mine = companyKey({ company });
  const clusters = (detectReposts(rows) as { company: string; role: string; repostCount: number; daysSpan: number; lastSeen: string }[]).filter((c) => companyKey({ company: c.company }) === mine);
  const postingChurn = computePostingChurn(clusters, rows.length > 0) as NonNullable<CompanyCardPayload["card"]>["postingChurn"];
  return { available: true, reason: null, card: { company, responsiveness: { label, facts }, postingChurn } };
}

import type { Application, Touch } from "./types";
import { normCompany } from "./evaluation";

// career-ops' company evidence card (web company-evidence, company-history.mjs computeResponsiveness), over the
// member's tracker: the responsiveness axis, ported in logic — an Applied row is a silent fact once 28 days have passed
// (DEFAULT_SILENCE_WINDOW_DAYS; younger is pending, not silent), a Responded … Rejected row is a responded fact, facts
// older than 365 days are stale and don't decide the label; silent + responded = mixed. The applied date is the one the
// status was set (upstream's status-log basis). The churn axis (detect-reposts over scan history) is not ported: the
// card leaves that row out rather than claim a check that did not run.

const SILENCE_WINDOW_DAYS = 28;
const STALE_AFTER_DAYS = 365;
const RESPONDED = new Set(["responded", "assessment", "interview", "offer", "hired", "rejected"]);
const OUTCOME: Record<string, string> = { responded: "Responded", assessment: "Assessment", interview: "Interview", offer: "Offer", hired: "Hired", rejected: "Rejected" };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export interface CompanyCardPayload { available: boolean; reason: string | null; card: { company: string; responsiveness: { label: string; facts: Record<string, unknown>[] } } | null }

export function companyCardPayload(apps: Application[], touches: Touch[], company: string, today: string): CompanyCardPayload {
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
  return { available: true, reason: null, card: { company, responsiveness: { label, facts } } };
}

// The member's profile as career-ops' config/profile.yml, for the blank-unknown gate (careerops/blank-unknown.mjs →
// statedAnswer). Only what the profile states is mapped; a key the portal has no field for stays absent, and the gate
// then leaves that question blank for the member — which is the rule.

import type { Workbook } from "../pipeline/types";

const lines = (v: unknown) => (typeof v === "string" ? v.split("\n").map((l) => l.trim()).filter(Boolean) : []);
const first = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** "No" / "Yes" as the member typed it under Targets › Visa status. Anything longer ("only for the US") is not a yes or a no. */
export function yesNo(v: unknown): boolean | undefined {
  const t = first(v).toLowerCase().replace(/[.!]+$/, "");
  if (/^(no|none|false|n|not needed|not required)$/.test(t)) return false;
  if (/^(yes|true|y|required|needed)$/.test(t)) return true;
  return undefined;
}

export function applyProfile(wb: Workbook | null | undefined): Record<string, unknown> {
  const w = (wb ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const sponsorship = yesNo(w["work-rights"]?.needsSponsorship);
  const range = first(w.salary?.range);
  const authorised = lines(w["work-rights"]?.authorizedIn);
  return {
    location: { ...(authorised.length ? { authorized_in: authorised } : {}), ...(sponsorship === undefined ? {} : { needs_sponsorship: sponsorship }) },
    compensation: range ? { target_range: range } : {},
  };
}

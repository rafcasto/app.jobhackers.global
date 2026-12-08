import { cleanText, scanText } from "./careerops/web/clean-markers.mjs";

// career-ops' clean-markers.mjs: postings, forms and pasted messages are untrusted, and invisible Unicode in them can be
// carried into a generated letter, email or CV without anyone seeing it. Upstream's audit and clean (vendored) run on a
// finished draft here, before it is copied, downloaded or saved. With joiners kept, a single ZWJ / ZWNJ / VS16 between
// the characters an emoji, Persian or Indic spelling needs stays; every other one is still reported.

export interface MarkerAudit { found: Record<string, number>; total: number; kept: number; joinersMatter: boolean }

export function auditMarkers(text: string, keepJoiners = false): MarkerAudit {
  const r = scanText(text, keepJoiners) as { found: Record<string, number>; kept: number };
  // Whether keeping joiners would change the answer — the option is offered only then.
  const withJoiners = keepJoiners ? r : (scanText(text, true) as { kept: number });
  return { found: r.found, total: Object.values(r.found).reduce((n, c) => n + c, 0), kept: r.kept, joinersMatter: withJoiners.kept > 0 };
}

export const cleanMarkers = (text: string, o: { ascii?: boolean; keepJoiners?: boolean } = {}) => cleanText(text, !!o.ascii, !!o.keepJoiners) as string;

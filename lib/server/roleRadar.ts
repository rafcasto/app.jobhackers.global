import { MAX_TEXT, compareDescriptions, hashText, identityWarnings } from "../pipeline/careerops/web/role-change-compare.mjs";
import { jaccardSimilarity, tokenize } from "../pipeline/careerops/web/jd-similarity.mjs";

// career-ops' Role Change Radar (role-change-radar.mjs radar(), web role-change-radar.tsx): has the posting changed since
// the member saved it? The baseline is the earliest saved description — here the posting text archived on the row
// (upstream: the report's embedded JD archive), capture date unknown — or, when the row has none, the first capture the
// member saves. A check captures the latest description (the public posting, or text the member pastes), refuses a
// capture that looks blocked, truncated or like another posting, and compares it with the baseline using upstream's own
// comparison (lib/role-change-compare.mjs, vendored). Ported in logic; the state lives on the application row
// (`roleRadar`) instead of data/role-change-radar/*.json. The baseline is never overwritten.

import type { RadarCapture, RadarComparison, RadarInput, RadarState } from "../pipeline/roleRadarTypes";
export type { RadarAction, RadarCapture, RadarComparison, RadarInput, RadarState } from "../pipeline/roleRadarTypes";
export interface RadarApp { url?: string | null; company: string; role: string; jd?: string | null }
export interface Extracted { text: string; url?: string; title?: string; company?: string }

const empty = (): RadarState => ({ version: 1, baseline: null, captures: [], comparisons: [], lastCheck: null });

/** check-jd-archive / validateCapture: refuse an empty, blocked or partial capture rather than compare it. */
export function validateCapture(c: { text?: unknown; truncated?: boolean } | null): void {
  const text = typeof c?.text === "string" ? c.text : "";
  if (!text.trim()) throw new Error("Unable to check: empty extraction. Paste the complete description instead.");
  if (/(?:verify you are human|access denied|captcha|sign in to continue)/i.test(text)) throw new Error("Unable to check: blocked or invalid posting. Paste publicly available text instead.");
  if (c?.truncated || text.length >= MAX_TEXT || text.trim().length < 100 || /(?:\[truncated\]|\[… cut at|\.\.\.\s*read more|…\s*$)/i.test(text)) throw new Error("Incomplete extraction: provide the complete description (100–59,999 characters).");
}

/** discoverBaseline: the row's archived posting, when it is a usable description. */
export function baselineFor(app: RadarApp): RadarCapture | null {
  const text = (app.jd ?? "").trim();
  try { validateCapture({ text }); } catch { return null; }
  return { text, hash: hashText(text), capturedAt: null, source: "The posting saved on this application", basis: "Earliest saved description", chronologyUncertain: true };
}

const JOB_ID_TOKEN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{5,}/gi;
const jobIdToken = (url = "") => { const m = url.match(JOB_ID_TOKEN); return m ? m[m.length - 1].toLowerCase() : null; };

/** radar(): one action on the stored state. Throws the sentence to show; a failed check is recorded in lastCheck by the caller. */
export async function radarStep(stored: RadarState | null | undefined, app: RadarApp, input: RadarInput, deps: { extract: (url: string) => Promise<Extracted>; now?: () => string }): Promise<RadarState> {
  const now = deps.now ?? (() => new Date().toISOString());
  const state: RadarState = stored && stored.version === 1 ? JSON.parse(JSON.stringify(stored)) : empty();
  if (!state.baseline) state.baseline = baselineFor(app);
  if (input.action === "load") return state;
  if (input.action === "review") {
    const c = state.comparisons.find((x) => x.id === input.comparisonId);
    if (!c) throw new Error("Comparison not found");
    c.reviewedAt = now();
    return state;
  }
  if (!state.baseline && input.action !== "baseline") throw new Error("No baseline: save the current description for future checks first.");
  if (state.baseline && input.action === "baseline") throw new Error("The preserved baseline already exists.");
  const manual = input.source === "paste";
  if (!manual && input.source !== "public") throw new Error("Choose public extraction or pasted text");
  if (!manual && !app.url) throw new Error("This application has no posting URL. Paste the description instead.");
  const raw: Extracted = manual ? { text: String(input.text ?? "") } : await deps.extract(app.url!);
  validateCapture(raw);
  if (!manual && state.baseline && raw.text.length < state.baseline.text.length * 0.35) throw new Error("Incomplete extraction: substantially less text than the baseline. Verify the full posting and paste it to compare.");
  const capturedAt = now();
  const labeled = (label: string) => raw.text.match(new RegExp(`^\\s*(?:\\*\\*)?${label}\\s*:(?:\\*\\*)?\\s*(.+)$`, "im"))?.[1]?.trim();
  const capture: RadarCapture = { text: raw.text, title: labeled("(?:Job title|Title)") || raw.title || null, company: labeled("Company") || raw.company || null, capturedAt, source: manual ? "User-provided paste (not independently verified)" : raw.url || app.url!, hash: hashText(raw.text) };
  const warnings: string[] = identityWarnings({ title: app.role, company: app.company, text: state.baseline?.text }, capture);
  if (!manual) warnings.push(...identityWarnings({ title: app.role, company: app.company }, raw));
  if (state.baseline && jaccardSimilarity(tokenize(state.baseline.text), tokenize(capture.text)) < 0.12) warnings.push("The description has very little text in common with the baseline; verify that this is the same opening.");
  if (!manual && jobIdToken(app.url!) && jobIdToken(capture.source) && jobIdToken(app.url!) !== jobIdToken(capture.source)) warnings.push("The destination URL identifies a different posting.");
  if (!manual) {
    try {
      const requested = new URL(app.url!), final = new URL(capture.source);
      if (requested.origin !== final.origin || requested.pathname.replace(/\/$/, "") !== final.pathname.replace(/\/$/, "")) warnings.push("The posting redirected to a different address; verify its identity before comparing.");
    } catch { /* not a URL: nothing to compare */ }
  }
  if (warnings.length) throw new Error(`Possible posting-identity mismatch: ${warnings.join(" ")} No comparison saved. Check the posting and paste the correct description.`);
  if (!state.baseline) {
    state.baseline = { ...capture, basis: "Saved for future checks", chronologyUncertain: false };
    state.lastCheck = { at: capturedAt, status: "baseline-saved" };
    return state;
  }
  if (!state.captures.some((c) => c.hash === capture.hash && c.source === capture.source)) state.captures.push(capture);
  const previous = state.comparisons.at(-1);
  let comparison = previous;
  if (!previous || previous.captureHash !== capture.hash || previous.source !== capture.source) {
    comparison = { id: `${capturedAt}-${state.comparisons.length}`, captureHash: capture.hash, source: capture.source, checkedAt: capturedAt, reviewedAt: null, ...(compareDescriptions(state.baseline.text, capture.text) as { changes: RadarComparison["changes"]; warnings: string[] }) };
    state.comparisons.push(comparison);
  }
  state.lastCheck = { at: capturedAt, status: "success", comparisonId: comparison!.id };
  return state;
}

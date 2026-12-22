// Filling an application form in the member's tab — career-ops' web apply (session → prefill → fill → handoff), with
// the member's own browser in place of the one career-ops launches. The steps, and who does each:
//   start   the Application kit names the role (over the bridge) and the posting opens in a new tab;
//   read    on the form, from the popup click (activeTab): inject the extractor in every frame we may read, keep the
//           richest frame — an ATS form is often an iframe;
//   draft   /api/extension/apply/prefill: one answer per field, gated server-side;
//   review  the popup; edits are kept here because the popup closes whenever the member clicks the page;
//   fill    /api/extension/apply/gate once more on what is about to be typed, then type it; the role's CV PDF
//           (/api/extension/apply/cv) goes on the résumé field, and on no other upload;
//   handoff there is nothing to hand over: it is already the member's tab. They check it and press Submit.
// Nothing here can submit a form (src/content/applyPage.ts).

import { ext, APP_ORIGIN } from "../shared/browser";
import { APPLY_ATTACH_CV, APPLY_PENDING_TTL_MS, isApplyTarget, type ApplyField, type ApplySession, type ApplyTarget } from "../../../lib/extension/contract";
import { formHasPassword, handoffVendor, looksLikeApplicationForm, richestFrame, APPLY_MAX_FIELDS } from "../../../lib/apply/form";
import type { PageFill, PageRead } from "../content/applyPage";
import { isResumeLabel } from "../../../lib/apply/careerops/resume-label.mjs";
import { ApiError, applyCv, applyGate, applyPrefill } from "./api";

const PENDING_KEY = "apply.pending", SESSION_KEY = "apply.session";
interface Pending { target: ApplyTarget; at: number }

export type ApplyRead =
  | { kind: "session"; session: ApplySession }
  /** The form is in a frame from another site: the popup asks for these origins (inside the member's click), then reads again. */
  | { kind: "permission"; origins: string[] }
  | { kind: "none"; reason: string };

export async function startApply(target: unknown): Promise<{ opened: true }> {
  if (!isApplyTarget(target)) throw new Error("That role can't be opened: it has no posting link.");
  await ext.storage.local.set({ [PENDING_KEY]: { target, at: Date.now() } satisfies Pending });
  await ext.storage.local.remove(SESSION_KEY);
  await ext.tabs.create({ url: target.url });
  return { opened: true };
}

export async function pendingApply(): Promise<ApplyTarget | null> {
  const p = (await ext.storage.local.get(PENDING_KEY))[PENDING_KEY] as Pending | undefined;
  return p && Date.now() - p.at < APPLY_PENDING_TTL_MS && isApplyTarget(p.target) ? p.target : null;
}

async function session(tabId: number): Promise<ApplySession | null> {
  const s = (await ext.storage.local.get(SESSION_KEY))[SESSION_KEY] as ApplySession | undefined;
  return s && s.tabId === tabId ? s : null;
}
const keep = (s: ApplySession) => ext.storage.local.set({ [SESSION_KEY]: s });

export async function applyState(tabId: number): Promise<{ pending: ApplyTarget | null; session: ApplySession | null }> {
  const [pending, s, tab] = await Promise.all([pendingApply(), session(tabId), ext.tabs.get(tabId).catch(() => null)]);
  // A session belongs to the page it was read on: after the member moves on, it is gone.
  const here = s && tab?.url && samePage(s.url, tab.url) ? s : null;
  return { pending, session: pending && here && here.target.applicationId === pending.applicationId ? here : null };
}
const pageKey = (u: string) => { try { const x = new URL(u); return `${x.origin}${x.pathname}`; } catch { return u; } };
const samePage = (a: string, b: string) => pageKey(a) === pageKey(b);

export async function clearApply(): Promise<null> { await ext.storage.local.remove([PENDING_KEY, SESSION_KEY]); return null; }

const inject = (tabId: number, target: { allFrames: true } | { frameIds: number[] }) => ext.scripting.executeScript({ target: { tabId, ...target }, files: ["applyPage.js"] });

export async function readForm(tabId: number): Promise<ApplyRead> {
  const target = await pendingApply();
  if (!target) return { kind: "none", reason: "Start from the Application kit in JobHackers: it names the role this form is for." };
  const tab = await ext.tabs.get(tabId);
  if (!tab.url || !/^https?:/.test(tab.url)) return { kind: "none", reason: "This isn't a web page." };
  if (new URL(tab.url).origin === APP_ORIGIN) return { kind: "none", reason: "That's JobHackers itself. Open the application form, then click the icon." };
  const vendor = handoffVendor(tab.url);
  if (vendor) return { kind: "none", reason: `${vendor} forms are filled by hand: they run over several signed-in pages. Use the Apply checklist in JobHackers to paste from.` };

  // Frames this click may not read are skipped by the browser, not an error; an unreadable top page is.
  await inject(tabId, { allFrames: true }).catch(() => inject(tabId, { frameIds: [0] }));
  const results = await ext.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => (globalThis as unknown as { __jhApply?: { read(): unknown } }).__jhApply?.read() ?? null })
    .catch(() => [] as chrome.scripting.InjectionResult<unknown>[]);
  const frames = results.flatMap((r) => (r.result ? [{ frameId: r.frameId, ...(r.result as PageRead) }] : []));
  if (!frames.length) return { kind: "none", reason: "The browser doesn't let extensions read this page." };
  const best = richestFrame(frames);
  const top = frames.find((f) => f.top) ?? frames[0];

  if (!best || !looksLikeApplicationForm(best.fields)) {
    if (best && formHasPassword(best.fields)) return { kind: "none", reason: "This page wants you to sign in or create an account first. Do that, open the application form itself, then click the icon again." };
    // The form may sit in a frame from another site that this click doesn't cover.
    const missing: string[] = [];
    for (const origin of new Set(frames.flatMap((f) => f.frames))) if (!frames.some((f) => pageOrigin(f.url) === origin) && !(await ext.permissions.contains({ origins: [`${origin}/*`] }).catch(() => false))) missing.push(origin);
    if (missing.length) return { kind: "permission", origins: missing };
    return { kind: "none", reason: "No application form on this page yet. If the site has an Apply button, press it, then click the icon again." };
  }
  if (best.fields.length > APPLY_MAX_FIELDS) return { kind: "none", reason: `This form has ${best.fields.length} fields, more than is filled in one go. Use the Apply checklist to paste from.` };

  const title = best.title || top.title || tab.title || "";
  const drafted = await applyPrefill({ applicationId: target.applicationId, title, url: top.url, fields: best.fields });
  // The role has a CV PDF: it goes on the résumé field unless the member turns that off in the review.
  const answers = { ...drafted.answers };
  if (drafted.cvPdf) for (const f of best.fields) if (resumeField(f)) answers[f.id] = { value: APPLY_ATTACH_CV, needs_confirmation: false };
  const s: ApplySession = { target: { ...target, company: drafted.company || target.company, role: drafted.role || target.role }, tabId, frameId: best.frameId, title, url: tab.url, fields: best.fields, answers, edited: [], truncated: drafted.truncated, cv: drafted.cv, cvPdf: drafted.cvPdf, readAt: new Date().toISOString() };
  await keep(s);
  return { kind: "session", session: s };
}
/** A file field that wants the résumé / CV — not a cover letter, a portfolio or an unlabelled upload (career-ops' isResumeField). */
export const resumeField = (f: ApplyField): boolean => f.type === "file" && !!isResumeLabel(f.label);
const pageOrigin = (u: string) => { try { return new URL(u).origin; } catch { return ""; } };

/** The member changed an answer in the popup: their word stands from here on (the gate keeps an edited field). */
export async function editAnswer(tabId: number, fieldId: string, value: string): Promise<null> {
  const s = await session(tabId);
  if (!s || !s.fields.some((f) => f.id === fieldId)) return null;
  const field = s.fields.find((f) => f.id === fieldId)!;
  // A file field holds one of two things: attach the CV (résumé fields only, and only when there is one), or nothing.
  if (field.type === "file") value = value === APPLY_ATTACH_CV && s.cvPdf && resumeField(field) ? APPLY_ATTACH_CV : "";
  s.answers[fieldId] = { value: value.slice(0, 20_000), needs_confirmation: false };
  if (!s.edited.includes(fieldId)) s.edited.push(fieldId);
  delete s.result;
  await keep(s);
  return null;
}

export async function fillForm(tabId: number): Promise<ApplySession> {
  const s = await session(tabId);
  if (!s) throw new ApiError("Read the form first.", "server", 0);
  const answers = Object.fromEntries(Object.entries(s.answers).map(([id, a]) => [id, a.value]));
  const gated = await applyGate({ fields: s.fields, answers, edited: s.edited, applicationId: s.target.applicationId });
  // The file rides with the fill only when a résumé field asks for it. A failed fetch doesn't stop the text answers.
  const wantsCv = s.cvPdf && s.fields.some((f) => resumeField(f) && s.answers[f.id]?.value === APPLY_ATTACH_CV);
  const cv = wantsCv ? await applyCv(s.target.applicationId).catch(() => null) : null;
  // The gate drops file fields; the attach choice is the member's and goes back in beside the gated text.
  const values = { ...gated.answers, ...Object.fromEntries(s.fields.filter((f) => resumeField(f) && s.answers[f.id]?.value === APPLY_ATTACH_CV).map((f) => [f.id, APPLY_ATTACH_CV])) };
  await inject(tabId, { frameIds: [s.frameId] });
  const [r] = await ext.scripting.executeScript({ target: { tabId, frameIds: [s.frameId] }, // Serialised into the page: it may name nothing from this file.
    func: (fields: ApplyField[], vals: Record<string, string>, file: { name: string; base64: string } | null) => (globalThis as unknown as { __jhApply: { fill(f: ApplyField[], v: Record<string, string>, c: unknown): Promise<unknown> } }).__jhApply.fill(fields, vals, file), args: [s.fields, values, cv] });
  const out = r?.result as PageFill | undefined;
  if (!out) throw new ApiError("Couldn't reach the form. Reload the page and read it again.", "server", 0);
  if (out.block) throw new ApiError(out.block, "server", 0);
  s.result = { steps: out.steps, navigated: out.navigated, blanked: gated.blanked };
  await keep(s);
  return s;
}

// What a read form is, judged the way career-ops' web apply judges it (web/src/lib/apply/session.ts: formHasPassword,
// looksLikeApplicationForm, pickFormFrame; unsupported-ats.mjs: the vendors it hands to the person). Pure — the
// extension runs these on what its in-page extractor returns, the server runs them again on what it is sent.

import type { ApplyField } from "./careerops/extract.generated";
export type { ApplyField } from "./careerops/extract.generated";

export const APPLY_MAX_FIELDS = 150;
const FIELD_TYPES = new Set<ApplyField["type"]>(["text", "email", "tel", "url", "number", "date", "textarea", "select", "checkbox", "radio", "file", "password"]);

/** A password box is a sign-in or account page, even when it also asks for an email. */
export const formHasPassword = (fields: readonly ApplyField[]): boolean => fields.some((f) => f.type === "password" || /\bpassword\b/i.test(f.label || ""));

export function looksLikeApplicationForm(fields: readonly ApplyField[]): boolean {
  if (formHasPassword(fields) || fields.length === 0) return false;
  const lab = (f: ApplyField) => (f.label || "").toLowerCase();
  const hasFile = fields.some((f) => f.type === "file");
  const hasEmail = fields.some((f) => f.type === "email" || /e-?mail/.test(lab(f)));
  const hasAppish = fields.some((f) => /first name|last name|full name|resume|résumé|\bcv\b|cover letter|phone|linkedin|github|why |portfolio|sponsorship|relocat/.test(lab(f)));
  if (hasFile || hasEmail || hasAppish) return true;
  const allSearch = fields.every((f) => /search|buscar|filtr|keyword|palabra|department|departa|office|oficina|location|ubicaci|remote|category|categor/.test(lab(f)) || /filter|search|keyword/.test((f.nativeId || "").toLowerCase()));
  if (allSearch) return false;
  if (fields.length <= 3 && fields.every((f) => !f.required)) return false;
  return true;
}

/** ATS forms often sit in an iframe: of every frame read, the one with the most fields is the form. */
export function richestFrame<T extends { fields: readonly ApplyField[] }>(frames: readonly T[]): T | null {
  let best: T | null = null;
  for (const f of frames) if (f.fields.length > (best?.fields.length ?? 0)) best = f;
  return best;
}

/** The vendors career-ops does not fill in-app (Workday, iCIMS, UKG): multi-page account flows it hands to the person. */
const HANDOFF_HOSTS: readonly [RegExp, string][] = [[/(^|\.)myworkdayjobs\.com$|(^|\.)myworkdaysite\.com$|(^|\.)workday\.com$/, "Workday"], [/(^|\.)icims\.com$/, "iCIMS"], [/(^|\.)ultipro\.com$|(^|\.)ukg\.(com|net)$/, "UKG"]];
export function handoffVendor(url: string): string | null {
  let host: string;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  return HANDOFF_HOSTS.find(([re]) => re.test(host))?.[1] ?? null;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The fields as the server accepts them: known types, bounded text, ids in the extractor's own shape. Anything else is dropped. */
export function sanitizeFields(raw: unknown): ApplyField[] {
  if (!Array.isArray(raw)) return [];
  const out: ApplyField[] = [];
  const seen = new Set<string>();
  for (const r of raw.slice(0, APPLY_MAX_FIELDS)) {
    const o = r as Partial<ApplyField> | null;
    if (!o || typeof o !== "object" || typeof o.id !== "string" || !/^co\d{1,4}$/.test(o.id) || seen.has(o.id) || !FIELD_TYPES.has(o.type as ApplyField["type"])) continue;
    seen.add(o.id);
    const options = Array.isArray(o.options) ? o.options.map((x) => str(x, 160)).filter(Boolean).slice(0, 200) : undefined;
    out.push({
      id: o.id, type: o.type as ApplyField["type"], label: str(o.label, 160), required: o.required === true,
      ...(options?.length ? { options } : {}),
      ...(typeof o.maxLength === "number" && o.maxLength > 0 ? { maxLength: Math.floor(o.maxLength) } : {}),
      ...(o.combobox === true ? { combobox: true } : {}),
      ...(str(o.nativeId, 200) ? { nativeId: str(o.nativeId, 200) } : {}),
    });
  }
  return out;
}

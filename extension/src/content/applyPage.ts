// Injected into an application form's page (and its frames) when the member asks the popup to read or fill it. Two
// functions on the isolated world's global, nothing else: read the fields, and type reviewed answers into them.
//
// Reading is career-ops' own extractor (web/src/lib/apply/extract.ts, vendored): it tags each control data-co-field.
// Filling is career-ops' fillSession (web/src/lib/apply/session.ts) with DOM events in place of Playwright, and the
// same rules, in the same order:
//   - never a submit, apply, next or any other button; never the Enter key (in a form, Enter can submit);
//   - never a password field, and nothing at all while the page shows one (a sign-in wall);
//   - never a consent / agreement checkbox — the member accepts those themselves;
//   - one file only: the role's CV PDF, on a field labelled résumé / CV, when the member left that on. A cover-letter,
//     portfolio or unlabelled upload is never touched;
//   - a value already on the form that this code did not write was typed by the member: it is left as it is;
//   - a choice is clicked only when it is the listed option, exactly or as its one whole-word match;
//   - every field is read back, and a value that did not land is reported, not counted.

import { extractFormInPage, type ApplyField } from "../../../lib/apply/careerops/extract.generated";
import { CONSENT_RE } from "../../../lib/apply/careerops/consent.generated";
import { pickComboboxOption } from "../../../lib/apply/careerops/option-match.mjs";
import { checkboxOptionWanted, checkboxSelections } from "../../../lib/apply/careerops/checkbox-options.mjs";
import { isResumeLabel } from "../../../lib/apply/careerops/resume-label.mjs";
import { APPLY_ATTACH_CV, type ApplyFillStep } from "../../../lib/extension/contract";

export interface PageRead { title: string; url: string; fields: ApplyField[]; top: boolean; /** Origins of frames on this page, for the popup to ask access to when the form is in one. */ frames: string[] }
export interface PageFill { steps: ApplyFillStep[]; navigated: boolean; block?: string }

const WRITTEN = "data-jh-written";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const all = (fid: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-co-field="${CSS.escape(fid)}"]`));
const shown = (el: Element) => (el as HTMLElement).getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";

function read(): PageRead {
  const form = extractFormInPage();
  // What is already typed in a field stays on the page: the draft needs the question, not the member's keystrokes.
  const title = form.title, fields = form.fields.map((f) => { const kept = { ...f }; delete kept.value; return kept; });
  const frames = new Set<string>();
  for (const f of Array.from(document.querySelectorAll("iframe[src]"))) { try { const o = new URL((f as HTMLIFrameElement).src, location.href); if (/^https?:$/.test(o.protocol) && o.origin !== location.origin) frames.add(o.origin); } catch { /* not a URL */ } }
  return { title, url: location.href, fields, top: window === window.top, frames: [...frames] };
}

/** Set a text control's value the way typing does: through the element's own setter, then input and change, so a framework's state follows. */
function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const set = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  el.focus();
  if (set) set.call(el, value); else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function setChecked(box: HTMLInputElement, want: boolean): boolean {
  if (box.checked === want) return true;
  box.click();
  if (box.checked === want) return true;
  // A styled box whose real input ignores clicks: its label toggles it.
  const label = box.labels?.[0] ?? (box.id ? document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(box.id)}"]`) : null);
  if (label) label.click();
  return box.checked === want;
}

async function combobox(el: HTMLInputElement, value: string): Promise<boolean> {
  // react-select: open, type to filter, CLICK the matching option. Never Enter.
  el.scrollIntoView({ block: "nearest" });
  el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  el.click();
  await sleep(150);
  type(el, value.replace(/[\r\n]+/g, " "));
  await sleep(300);
  const options = Array.from(document.querySelectorAll<HTMLElement>('.select__menu .select__option, .select__menu-list [role="option"], [class*="menu" i] [role="option"]')).filter(shown);
  const pick = pickComboboxOption(options.map((o) => o.innerText), value) as number;
  if (pick >= 0) {
    options[pick].dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    options[pick].click();
    return true;
  }
  // No exact or single whole-word option: close the menu, clear what was typed, leave the field for the member.
  type(el, "");
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  el.blur();
  return false;
}

async function fillOne(meta: ApplyField, value: string): Promise<{ ok: boolean; note?: string }> {
  const els = all(meta.id);
  const el = els[0];
  if (!el) return { ok: false, note: "The field is no longer on the page. Read the form again." };
  if (meta.type === "checkbox" && CONSENT_RE.test(meta.label || "")) return { ok: false, note: "Consent: tick it yourself." };

  if (meta.combobox) return (await combobox(el as HTMLInputElement, value)) ? { ok: true } : { ok: false, note: "No matching option. Pick it yourself." };

  if (meta.type === "select") {
    const sel = el as HTMLSelectElement;
    const want = norm(value).toLowerCase();
    const opt = Array.from(sel.options).find((o) => norm(o.textContent).toLowerCase() === want) ?? Array.from(sel.options).find((o) => o.value.toLowerCase() === want);
    if (!opt) return { ok: false, note: "No matching option. Pick it yourself." };
    sel.value = opt.value;
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    return { ok: sel.value === opt.value };
  }

  if (meta.type === "checkbox" && meta.options?.length) {
    const wanted = checkboxSelections(value, meta.options) as string[];
    let checked = 0, missed = 0;
    for (const box of els as HTMLInputElement[]) {
      const opt = box.getAttribute("data-co-option") || "";
      // A consent option keeps its own words, or the extractor's mark. The group's title does not make every box consent.
      if (CONSENT_RE.test(opt) || box.getAttribute("data-co-consent") === "1") continue;
      const want = checkboxOptionWanted(wanted, opt) as boolean;
      if (!setChecked(box, want)) missed += 1; else if (want) checked += 1;
    }
    const actionable = wanted.filter((o) => !CONSENT_RE.test(o));
    const ok = missed === 0 && checked === actionable.length && actionable.length === wanted.length;
    return ok ? { ok } : { ok, note: "Not every choice could be ticked. Check this one." };
  }

  if (meta.type === "checkbox") {
    const want = ["true", "1", "yes", "on", "checked"].includes(value.toLowerCase());
    return setChecked(el as HTMLInputElement, want) ? { ok: true } : { ok: false, note: "Couldn't tick it. Do this one yourself." };
  }

  if (meta.type === "radio") {
    const radios = els as HTMLInputElement[];
    const r = radios.find((x) => x.getAttribute("data-co-option") === value) ?? radios.find((x) => norm(x.getAttribute("data-co-option")).toLowerCase() === norm(value).toLowerCase());
    if (!r) return { ok: false, note: "No matching choice. Pick it yourself." };
    return setChecked(r, true) ? { ok: true } : { ok: false, note: "Couldn't select it. Do this one yourself." };
  }

  const input = el as HTMLInputElement | HTMLTextAreaElement;
  if ((input.getAttribute("type") || "").toLowerCase() === "password") return { ok: false, note: "A password field is never filled." };
  const answer = value.trim();
  const current = input.value.trim();
  // Only what this code wrote may be replaced; anything else on the form was typed by the member.
  if (current && current !== answer && current !== input.getAttribute(WRITTEN)) return { ok: false, note: "Left as you had it." };
  const max = (input as HTMLInputElement).maxLength;
  if (max > 0 && answer.length > max) return { ok: false, note: `Longer than the field allows (${max} characters). Shorten it.` };
  if (current !== answer) type(input, answer);
  input.setAttribute(WRITTEN, answer);
  // A date or number box drops what it cannot parse: read it back.
  return input.value.trim() === answer ? { ok: true } : { ok: false, note: "The field didn't accept this value. Type it yourself." };
}

export interface CvFile { name: string; base64: string }

/** Put the CV PDF on a résumé field's own <input type=file> — it works behind a dropzone too, as setInputFiles does. */
function attach(meta: ApplyField, cv: CvFile): { ok: boolean; note?: string } {
  const input = all(meta.id)[0] as HTMLInputElement | undefined;
  if (!input || input.type !== "file") return { ok: false, note: "The upload field is no longer on the page. Attach your CV yourself." };
  // A file the member already chose stays, unless it is the one this code attached.
  if (input.files?.length && input.getAttribute(WRITTEN) !== input.files[0].name) return { ok: false, note: "Left the file you chose." };
  const bin = atob(cv.base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const data = new DataTransfer();
  data.items.add(new File([bytes], cv.name, { type: "application/pdf" }));
  input.files = data.files;
  input.setAttribute(WRITTEN, cv.name);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return input.files?.length === 1 && input.files[0].name === cv.name ? { ok: true, note: `${cv.name} attached. Open it once to check.` } : { ok: false, note: "The site didn't take the file. Attach your CV yourself." };
}

async function fill(fields: ApplyField[], answers: Record<string, string>, cv?: CvFile | null): Promise<PageFill> {
  if (fields.some((f) => f.type === "password") || Array.from(document.querySelectorAll('input[type="password"]')).some(shown)) {
    return { steps: [], navigated: false, block: "This page wants you to sign in or create an account first. Do that, then read the form again." };
  }
  const start = location.pathname;
  const steps: ApplyFillStep[] = [];
  for (const meta of fields) {
    const value = (answers[meta.id] ?? "").toString();
    if (meta.type === "file") {
      // The CV, on a résumé field, when asked for. Every other upload is the member's.
      if (value !== APPLY_ATTACH_CV || !isResumeLabel(meta.label)) continue;
      let a: { ok: boolean; note?: string };
      try { a = cv ? attach(meta, cv) : { ok: false, note: "Your CV PDF couldn't be fetched. Attach it yourself." }; } catch { a = { ok: false, note: "Couldn't attach the file. Do this one yourself." }; }
      steps.push({ fieldId: meta.id, label: meta.label || "Resume", ok: a.ok, ...(a.note ? { note: a.note } : {}) });
      continue;
    }
    if (meta.type === "password" || value === "") continue;
    let r: { ok: boolean; note?: string };
    try { r = await fillOne(meta, value); } catch { r = { ok: false, note: "Couldn't fill it. Do this one yourself." }; }
    steps.push({ fieldId: meta.id, label: meta.label, ok: r.ok, ...(r.note ? { note: r.note } : {}) });
  }
  (document.activeElement as HTMLElement | null)?.blur?.();
  return { steps, navigated: location.pathname !== start };
}

(globalThis as unknown as { __jhApply: { read: typeof read; fill: typeof fill } }).__jhApply = { read, fill };

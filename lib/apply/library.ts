// The answer library: what the member put on earlier application forms, kept by question, so the next form starts from
// their own words. Written when a form is filled (app/api/extension/apply/gate), read when the next one is drafted
// (lib/server/applyPrefill.ts). Pure: lib/server/answerLibrary.ts does the I/O.
//
// Three kinds of question, by career-ops' own classifier (careerops/blank-unknown.mjs → classifyApplyQuestion):
//   reusable   a fact about the member (notice period, a portfolio link, years of experience) — the same on every form.
//   sensitive  legal, visa, salary, demographic, relocation, start date. Saved only when the member typed it; reused,
//              but always flagged for a look, because the right answer can change with the role and the country.
//   essay      "why us", a cover note, how you heard of them: written for one company. Kept for the member to read and
//              offered to the model as reference in their voice — never typed into another company's form as is.

import { classifyApplyQuestion } from "./careerops/blank-unknown.mjs";
import { isAiDirectedField } from "./careerops/ai-directed-field.mjs";
import { CONSENT_RE } from "./careerops/consent.generated";
import type { ApplyField } from "./form";
import type { ApplyAnswers } from "./prefill";

export type LibraryKind = "reusable" | "sensitive" | "essay";
export interface LibraryEntry {
  /** The question, normalized: what two forms asking the same thing share. */
  key: string;
  /** The question as the last form spelled it. */
  question: string;
  kind: LibraryKind;
  value: string;
  /** The member typed this answer (in the extension's review, or on the library page): their word stands. */
  edited: boolean;
  /** The field's type on the last form (text, select, radio, checkbox…). */
  type: string;
  company?: string; role?: string; applicationId?: string;
  /** How many forms carried this answer. */
  uses: number;
  createdAt: number; updatedAt: number;
}

export const LIBRARY_MAX_VALUE = 20_000;
/** How many of the member's own essay answers the drafting model is shown, and how much of each. */
export const LIBRARY_REFERENCE_MAX = 12;
export const LIBRARY_REFERENCE_CHARS = 1_500;

const SENSITIVE = new Set(["eeo", "legal", "salary-history", "salary", "sponsorship", "work-authorization", "auth-unresolved", "relocation", "start-date"]);
const ONE_COMPANY = new Set(["essay", "source"]);
/** Who the member is: the profile already states it, so the library would only repeat it. */
const IDENTITY_RE = /^(?:(?:first|last|full|middle|given|family|preferred|legal) )?names?$|^surname$|\be ?mail\b|\b(?:phone|mobile|telephone)\b/;

/** What two forms asking the same thing share: lower case, no "required" marks, no punctuation. */
export function questionKey(label: string): string {
  return String(label || "").toLowerCase().replace(/\((?:required|optional)\)/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 300);
}

export function libraryKind(field: Pick<ApplyField, "type" | "label">): LibraryKind {
  const c = classifyApplyQuestion(field) as string | null;
  return c && SENSITIVE.has(c) ? "sensitive" : c && ONE_COMPANY.has(c) ? "essay" : "reusable";
}

/** A field the library never holds: a file, a password, a consent box, a question addressed to an AI, a name or an email. */
function skipped(f: ApplyField, key: string): boolean {
  return !key || f.type === "file" || f.type === "password" || (f.type === "checkbox" && CONSENT_RE.test(f.label)) || !!isAiDirectedField(f) || IDENTITY_RE.test(key);
}

const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();
const byKey = (entries: readonly LibraryEntry[]) => new Map(entries.map((e) => [e.key, e]));

/**
 * A filled form → what to remember. `answers` are the values that passed the gate (what was typed); `edited` the fields
 * whose value is the member's own. A sensitive answer is remembered only when it is the member's own — one that came
 * from the profile is already there.
 */
export function collectEntries(input: { fields: readonly ApplyField[]; answers: Record<string, string>; edited: readonly string[] }): Pick<LibraryEntry, "key" | "question" | "kind" | "value" | "edited" | "type">[] {
  const edited = new Set(input.edited);
  const out = new Map<string, Pick<LibraryEntry, "key" | "question" | "kind" | "value" | "edited" | "type">>();
  for (const f of input.fields) {
    const key = questionKey(f.label);
    const value = (input.answers[f.id] ?? "").trim().slice(0, LIBRARY_MAX_VALUE);
    if (skipped(f, key) || !value || out.has(key)) continue;
    const kind = libraryKind(f);
    if (kind === "sensitive" && !edited.has(f.id)) continue;
    out.set(key, { key, question: f.label.trim().slice(0, 300), kind, value, edited: edited.has(f.id), type: f.type });
  }
  return [...out.values()];
}

/** The member's own words are not replaced by a draft they only accepted. */
export const keepsExisting = (existing: Pick<LibraryEntry, "edited"> | undefined, incoming: Pick<LibraryEntry, "edited">) => !!existing?.edited && !incoming.edited;

/** A saved value as this form can take it: one of the form's own options, spelled its way, or null. */
function fits(f: ApplyField, e: LibraryEntry): string | null {
  if ((f.type === "checkbox") !== (e.type === "checkbox")) return null;
  if (!f.options?.length || f.combobox || f.type === "checkbox") return e.value;
  return f.options.find((o) => same(o, e.value)) ?? null;
}

/**
 * The drafted answers, with the library's on top. The member's own answer to the same question replaces the draft; an
 * answer they only accepted fills a blank. An essay is never carried over. A sensitive answer comes back flagged.
 */
export function applyLibrary(input: { fields: readonly ApplyField[]; answers: ApplyAnswers; entries: readonly LibraryEntry[] }): { answers: ApplyAnswers; reused: string[] } {
  const lib = byKey(input.entries);
  const answers: ApplyAnswers = { ...input.answers };
  const reused: string[] = [];
  for (const f of input.fields) {
    const key = questionKey(f.label);
    const e = lib.get(key);
    if (!e || e.kind === "essay" || skipped(f, key)) continue;
    if (!e.edited && answers[f.id]?.value) continue;
    const value = fits(f, e);
    if (value === null) continue;
    answers[f.id] = e.kind === "sensitive"
      ? { value, needs_confirmation: true, reason: "From your answer library. Check it still fits this role." }
      : { value, needs_confirmation: false, reason: "From your answer library." };
    reused.push(f.id);
  }
  return { answers, reused };
}

/**
 * At the fill: the fields whose value is the library's own-words answer to that question. The gate lets a legal, visa
 * or salary value through only when the member typed it — and they did, on an earlier form.
 */
export function libraryEdited(input: { fields: readonly ApplyField[]; answers: Record<string, string>; entries: readonly LibraryEntry[] }): string[] {
  const lib = byKey(input.entries);
  return input.fields.filter((f) => { const e = lib.get(questionKey(f.label)); return !!e && e.edited && e.kind !== "essay" && typeof input.answers[f.id] === "string" && same(input.answers[f.id], e.value); }).map((f) => f.id);
}

/** The member's own essay answers, newest first, for the drafting model: reference for facts and voice. */
export function libraryReference(entries: readonly LibraryEntry[]): string {
  const own = entries.filter((e) => e.kind === "essay" && e.edited && e.value.trim()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, LIBRARY_REFERENCE_MAX);
  if (!own.length) return "";
  return own.map((e) => `Q${e.company ? ` (asked by ${e.company})` : ""}: ${e.question}\nA: ${e.value.trim().slice(0, LIBRARY_REFERENCE_CHARS)}`).join("\n\n");
}

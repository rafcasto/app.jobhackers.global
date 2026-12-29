import { DEFAULT_TEMPLATES, PLACEHOLDERS, STEPS, isStepKey, parseTemplate, renderEmail, sampleData, type EmailTemplate, type StepKey } from "./inviteEmails";
import { RESET_PLACEHOLDERS, RESET_TEMPLATE, renderResetEmail } from "./passwordReset";
import type { RenderedEmail } from "./emailLayout";
import { tokensOf } from "@/lib/text/types";

// The emails an editor may reword: the five invitation emails and the password reset. When each goes out, to whom, its
// link and its small print stay in the code. No I/O, so the preview and the email sent are the same code.

export type EmailKey = StepKey | "reset";
export const isEmailKey = (v: unknown): v is EmailKey => v === "reset" || isStepKey(v);
export const EMAILS: readonly { key: EmailKey; label: string; when: string }[] = [
  ...STEPS.map((s) => ({ key: s.key, label: s.label, when: s.day === 0 ? "Sent as soon as an invitation is created." : `Sent ${s.day} days after the invitation, unless they have joined or the link no longer works.` })),
  { key: "reset", label: "Password reset", when: "Sent when a member asks to reset their password." },
];
export const originalEmail = (key: EmailKey): EmailTemplate => (key === "reset" ? RESET_TEMPLATE : DEFAULT_TEMPLATES[key]);
export const placeholdersOf = (key: EmailKey): Readonly<Record<string, string>> => (key === "reset" ? RESET_PLACEHOLDERS : PLACEHOLDERS);
export const sameEmail = (a: EmailTemplate, b: EmailTemplate) => a.subject === b.subject && a.heading === b.heading && a.body === b.body && a.button === b.button;

const words = (t: EmailTemplate) => `${t.subject}\n${t.heading}\n${t.body}\n${t.button}`;
/** An edit, cleaned, or a sentence saying what to fix. Placeholders the live email uses must stay somewhere in it. */
export function parseEmail(key: EmailKey, v: unknown, live: EmailTemplate): EmailTemplate | string {
  const t = parseTemplate(v, placeholdersOf(key));
  if (typeof t === "string") return t;
  const now = tokensOf(words(t)), was = tokensOf(words(live));
  const lost = tokensOf(words(originalEmail(key))).find((k) => was.includes(k) && !now.includes(k));
  return lost ? `Keep {{${lost}}} somewhere in the email: it fills itself in.` : t;
}

/** The email as it would arrive, with made-up details. */
export function previewEmail(key: EmailKey, t: EmailTemplate, origin: string, email: string): RenderedEmail {
  return key === "reset" ? renderResetEmail({ firstName: "Alex", email, link: `${origin}/login`, origin }, t) : renderEmail(t, sampleData(key, origin, email));
}

import "server-only";
import { adminDb } from "../firebase/admin";
import type { EmailTemplate } from "../access/inviteEmails";
import { EMAILS, originalEmail, type EmailKey } from "../access/siteEmails";
import { readResetTemplate, saveResetTemplate } from "./passwordReset";
import { readTemplates, saveTemplate } from "./inviteEmails";
import { versions } from "./siteText";

// What the editor's Emails tab reads and writes. The live invitation emails stay where Admin › Emails keeps them
// (`config/inviteEmails`), so both screens edit the same ones. Drafts (`config/emailDrafts`) are never sent.

const drafts = () => adminDb().doc("config/emailDrafts");
export const emailHistoryKey = (key: EmailKey) => `email.${key}`;

export type EmailState = Record<EmailKey, { live: EmailTemplate; edited: boolean; draft: EmailTemplate | null }>;

export async function readEmails(): Promise<EmailState> {
  const [invites, reset, draft] = await Promise.all([readTemplates(), readResetTemplate(), drafts().get()]);
  const d = (draft.data() ?? {}) as Partial<Record<EmailKey, EmailTemplate>>;
  return Object.fromEntries(EMAILS.map(({ key }) => [key, {
    live: key === "reset" ? reset ?? originalEmail(key) : invites.templates[key],
    edited: key === "reset" ? !!reset : invites.edited.includes(key),
    draft: d[key] ?? null,
  }])) as EmailState;
}

export async function saveEmailDraft(key: EmailKey, t: EmailTemplate | null): Promise<void> {
  const { FieldValue } = await import("firebase-admin/firestore");
  await drafts().set({ [key]: t ?? FieldValue.delete() }, { merge: true });
}

/** Note a published email, so an earlier wording can be brought back. */
export async function recordEmail(key: EmailKey, from: EmailTemplate | null, to: EmailTemplate | null, uid: string): Promise<void> {
  await versions(emailHistoryKey(key)).add({ at: Date.now(), uid, from, to });
}

/** Null puts the original back. */
export async function publishEmail(key: EmailKey, t: EmailTemplate | null, uid: string): Promise<void> {
  const before = (await readEmails())[key];
  if (key === "reset") await saveResetTemplate(t); else await saveTemplate(key, t);
  await Promise.all([saveEmailDraft(key, null), recordEmail(key, before.edited ? before.live : null, t, uid)]);
}

import { companyKeys } from "./match";

// Which application an email with a contact belongs to, when the contact is on more than one. In order:
//   1. thread — the email is in a thread the member started from an application;
//   2. only   — the contact is on one application;
//   3. named  — the subject or body names the role or company of exactly one of the contact's applications;
//   4. none   — the member picks (the email is kept with `needsApplication`).
// Pure — tested in tests/mailAttribute.test.ts.

export interface AttributeApp { id: string; company: string; role?: string }
export type Attribution = { applicationId: string; reason: "thread" | "only" | "named" } | { applicationId: null; reason: "none" };

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const has = (text: string, phrase: string) => phrase.length >= 3 && ` ${text} `.includes(` ${phrase} `);

export function attributeApplication(input: { threadAppId?: string | null; appIds: string[]; apps: AttributeApp[]; subject: string; body: string }): Attribution {
  const ids = [...new Set(input.appIds)];
  if (input.threadAppId && (ids.length === 0 || ids.includes(input.threadAppId))) return { applicationId: input.threadAppId, reason: "thread" };
  if (ids.length === 1) return { applicationId: ids[0], reason: "only" };
  if (ids.length === 0) return { applicationId: null, reason: "none" };
  const mine = input.apps.filter((a) => ids.includes(a.id));
  const subject = fold(input.subject), body = fold(input.body.slice(0, 4000));
  // The role is the sharper signal (one recruiter, one company, two roles); the subject beats the body.
  for (const text of [subject, body]) {
    const byRole = mine.filter((a) => a.role && has(text, fold(a.role)));
    if (byRole.length === 1) return { applicationId: byRole[0].id, reason: "named" };
    const byCompany = mine.filter((a) => has(text, companyKeys(a.company).phrase));
    if (byCompany.length === 1) return { applicationId: byCompany[0].id, reason: "named" };
  }
  return { applicationId: null, reason: "none" };
}

import "server-only";
import { adminAuth, adminDb } from "../firebase/admin";
import { inviteState, type Invite } from "../access/invites";
import { DEFAULT_TEMPLATES, STEPS, dueStep, nextEmailAt, parseTemplate, renderEmail, type EmailTemplate, type EmailTemplates, type StepKey } from "../access/inviteEmails";
import { decrypt } from "./mail/crypto";
import { checkMembership } from "./membership";
import { sendWithResend } from "./resend";

// Sending the invitation emails. An invitation carries its own schedule (`emailStep`, `nextEmailAt`); the hourly cron
// takes what is due and checks the invitation again just before each send.

const config = () => adminDb().doc("config/inviteEmails");
const MAX_FAILS = 5;

export async function readTemplates(): Promise<{ templates: EmailTemplates; edited: StepKey[] }> {
  const saved = (await config().get()).data() ?? {};
  const templates = { ...DEFAULT_TEMPLATES }, edited: StepKey[] = [];
  for (const { key } of STEPS) {
    const t = saved[key] ? parseTemplate(saved[key]) : null;
    if (t && typeof t !== "string") { templates[key] = t; edited.push(key); }
  }
  return { templates, edited };
}

/** Null puts the original back. */
export async function saveTemplate(step: StepKey, t: EmailTemplate | null): Promise<void> {
  const { FieldValue } = await import("firebase-admin/firestore");
  await config().set({ [step]: t ?? FieldValue.delete() }, { merge: true });
}

async function isMemberEmail(email: string): Promise<boolean> {
  const u = await adminAuth().getUserByEmail(email).catch((e: { code?: string }) => { if (e.code === "auth/user-not-found") return null; throw e; });
  return !!u && (u.disabled || checkMembership(u.uid));
}

export type Delivery = "sent" | "nothing-due";

/** Send this invitation's due email, if it still has one. Throws when the send failed; it stays due and is tried again. */
export async function deliverInviteEmail(id: string, templates?: EmailTemplates): Promise<Delivery> {
  const db = adminDb(), ref = db.collection("invites").doc(id);
  const before = (await ref.get()).data() as Invite | undefined;
  if (!before) return "nothing-due";
  if (inviteState(before) === "pending" && await isMemberEmail(before.email)) { await ref.update({ nextEmailAt: null }); return "nothing-due"; }
  const t = templates ?? (await readTemplates()).templates;

  // Claim the step first, so two runs can't both send it.
  const claim = await db.runTransaction(async (tx) => {
    const i = (await tx.get(ref)).data() as Invite | undefined;
    if (!i) return null;
    const step = i.sealed && i.origin ? dueStep(i) : null;
    if (step === null) {
      const next = i.sealed && inviteState(i) === "pending" ? nextEmailAt(i, i.emailStep ?? -1) : null;
      if ((i.nextEmailAt ?? null) !== next) tx.update(ref, { nextEmailAt: next });
      return null;
    }
    tx.update(ref, { emailStep: step, nextEmailAt: nextEmailAt(i, step), lastEmailAt: Date.now() });
    return { i, step };
  });
  if (!claim) return "nothing-due";
  const { i, step } = claim;
  try {
    const mail = renderEmail(t[STEPS[step].key], { firstName: i.firstName ?? "", email: i.email, expiresAt: i.expiresAt, link: `${i.origin}/invite/${decrypt(i.sealed!)}`, stopUrl: `${i.origin}/invite/stop/${id}`, origin: i.origin! });
    await sendWithResend(i.email, mail, { key: `invite-${id}-${step}`, stopPost: `${i.origin}/api/invite/stop?id=${id}` });
    await ref.update({ emailError: null, emailFails: 0 }).catch(() => { /* a note; the email is out */ });
    return "sent";
  } catch (e) {
    const message = (e instanceof Error ? e.message : "Unknown error").slice(0, 300);
    await db.runTransaction(async (tx) => {
      const now = (await tx.get(ref)).data() as Invite | undefined;
      if (!now) return;
      const fails = (now.emailFails ?? 0) + 1, over = fails >= MAX_FAILS || inviteState(now) !== "pending" || (step > 0 && !!now.remindersStoppedAt);
      tx.update(ref, { emailStep: i.emailStep ?? -1, lastEmailAt: i.lastEmailAt ?? null, emailError: message, emailFails: fails, nextEmailAt: over ? null : Date.now() });
    });
    throw new Error(message);
  }
}

export async function sendDueInviteEmails(budgetMs: number): Promise<{ due: number; sent: number; failed: number }> {
  const started = Date.now();
  const due = await adminDb().collection("invites").where("nextEmailAt", "<=", started).orderBy("nextEmailAt").limit(500).get();
  if (due.empty) return { due: 0, sent: 0, failed: 0 };
  const { templates } = await readTemplates();
  let sent = 0, failed = 0;
  for (const d of due.docs) {
    if (Date.now() - started > budgetMs) break;
    try {
      if (await deliverInviteEmail(d.id, templates) === "sent") { sent++; await new Promise((r) => setTimeout(r, 600)); } // Resend allows a couple of requests a second
    } catch (e) { failed++; console.error(JSON.stringify({ at: "invite.email", invite: d.id.slice(0, 8), error: e instanceof Error ? e.message : String(e) })); }
  }
  return { due: due.size, sent, failed };
}

/** The person asked for no more reminders. Their link keeps working. */
export async function stopReminders(id: string): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(id)) return;
  const ref = adminDb().collection("invites").doc(id);
  if ((await ref.get()).exists) await ref.update({ remindersStoppedAt: Date.now(), nextEmailAt: null });
}

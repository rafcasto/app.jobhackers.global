import "server-only";
import { adminAuth, adminDb } from "../firebase/admin";
import { parseTemplate, type EmailTemplate } from "../access/inviteEmails";
import { allowReset, RESET_PLACEHOLDERS, renderResetEmail, resetLink } from "../access/passwordReset";
import { checkMembership } from "./membership";
import { sendWithResend } from "./resend";

// `passwordResets/{uid}` — server-only (firestore.rules): when this member's recent reset emails were sent.

const wording = () => adminDb().doc("config/resetEmail");

/** The reworded email, or null while it says what the code says. */
export async function readResetTemplate(): Promise<EmailTemplate | null> {
  const saved = (await wording().get()).data()?.template;
  const t = saved ? parseTemplate(saved, RESET_PLACEHOLDERS) : null;
  return typeof t === "string" ? null : t;
}
/** Null puts the original back. */
export async function saveResetTemplate(t: EmailTemplate | null): Promise<void> {
  if (t) await wording().set({ template: t }); else await wording().delete();
}

/** Email this address a reset link, if it belongs to a member who hasn't just had one. */
export async function sendPasswordReset(email: string, origin: string): Promise<"sent" | "no-member" | "too-many"> {
  const auth = adminAuth(), db = adminDb();
  const user = await auth.getUserByEmail(email).catch((e: { code?: string }) => { if (e.code === "auth/user-not-found") return null; throw e; });
  // Anyone can make a Firebase account for any address, so an account alone doesn't get our email.
  if (!user || !(await checkMembership(user.uid))) return "no-member";

  const ref = db.doc(`passwordResets/${user.uid}`), now = Date.now();
  const allowed = await db.runTransaction(async (tx) => {
    const sentAt = allowReset(((await tx.get(ref)).data()?.sentAt as number[] | undefined) ?? [], now);
    if (sentAt) tx.set(ref, { sentAt });
    return !!sentAt;
  });
  if (!allowed) return "too-many";

  try {
    const [link, profile, reworded] = await Promise.all([auth.generatePasswordResetLink(email), db.doc(`users/${user.uid}`).get(),
      readResetTemplate().catch(() => null)]); // the original still gets them back in
    const firstName = String(profile.data()?.firstName || user.displayName?.split(" ")[0] || "");
    await sendWithResend(email, renderResetEmail({ firstName, email, link: resetLink(link, origin), origin }, reworded ?? undefined));
    return "sent";
  } catch (e) {
    // Nothing went out, so it doesn't count: they can ask again straight away.
    const { FieldValue } = await import("firebase-admin/firestore");
    await ref.update({ sentAt: FieldValue.arrayRemove(now) }).catch(() => { /* the limit lifts by itself */ });
    throw e;
  }
}

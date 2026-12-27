import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { adminDb } from "../firebase/admin";
import { encrypt } from "./mail/crypto";
import { INVITE_DAYS, inviteRefusal, inviteState, type Invite, type InviteRow } from "../access/invites";

// `invites/{sha256(token)}` — server-only (firestore.rules). The admin sees the link once, when it is made;
// an encrypted copy stays while the invitation is open, for the reminder emails (lib/server/inviteEmails.ts).

const DAY = 86_400_000;
const col = () => adminDb().collection("invites");
const idOf = (token: string) => createHash("sha256").update(token).digest("hex");

export async function readInvite(token: string): Promise<Invite | null> {
  if (!/^[\w-]{20,100}$/.test(token)) return null;
  return ((await col().doc(idOf(token)).get()).data() as Invite | undefined) ?? null;
}

/** What ends an invitation's emails and forgets its link. */
const CLOSED = { nextEmailAt: null, sealed: null };

/** A new link for this email, with its emails starting over. Any earlier unused link for it stops working. */
export async function createInvite({ email, firstName, createdBy, origin }: { email: string; firstName: string; createdBy: string; origin: string }): Promise<{ id: string; token: string }> {
  const token = randomBytes(32).toString("base64url"), now = Date.now();
  const earlier = await col().where("email", "==", email).get();
  const batch = adminDb().batch();
  for (const d of earlier.docs)
    if (inviteState(d.data() as Invite, now) === "pending") batch.update(d.ref, { cancelledAt: now, ...CLOSED });
    else if (d.get("sealed")) batch.update(d.ref, CLOSED);
  // "Stop these reminders" holds for the person, not for one link: a new one brings the welcome only.
  const stopped = earlier.docs.some((d) => d.get("remindersStoppedAt")) ? now : null;
  // Without MAIL_TOKEN_KEY the link still works; it just can't be emailed.
  let sealed: string | null = null;
  try { sealed = encrypt(token); } catch (e) { console.error(JSON.stringify({ at: "invite.create", error: e instanceof Error ? e.message : String(e) })); }
  const invite: Invite = { email, createdAt: now, expiresAt: now + INVITE_DAYS * DAY, createdBy, usedAt: null, usedBy: null, cancelledAt: null,
    firstName, origin, sealed, emailStep: -1, nextEmailAt: sealed ? now : null, lastEmailAt: null, emailError: null, emailFails: 0, remindersStoppedAt: stopped };
  batch.create(col().doc(idOf(token)), invite);
  await batch.commit();
  return { id: idOf(token), token };
}

export async function listInvites(): Promise<InviteRow[]> {
  const now = Date.now();
  return (await col().orderBy("createdAt", "desc").limit(500).get()).docs.map((d) => {
    const i = d.data() as Invite;
    return { id: d.id, email: i.email, createdAt: i.createdAt, expiresAt: i.expiresAt, usedAt: i.usedAt ?? null, state: inviteState(i, now),
      firstName: i.firstName ?? "", emailsSent: (i.emailStep ?? -1) + 1, nextEmailAt: i.nextEmailAt ?? null, emailError: i.emailError ?? null, remindersStopped: !!i.remindersStoppedAt };
  });
}

/** False when there was nothing left to cancel (unknown, used, or already cancelled). */
export async function cancelInvite(id: string): Promise<boolean> {
  const ref = col().doc(id);
  return adminDb().runTransaction(async (tx) => {
    const i = (await tx.get(ref)).data() as Invite | undefined;
    if (!i || i.usedAt || i.cancelledAt) return false;
    tx.update(ref, { cancelledAt: Date.now(), ...CLOSED });
    return true;
  });
}

/**
 * Spend the invitation for this email, then run `grant`. The transaction lets one request through; if `grant` fails
 * the invitation is handed back so the person can try again. Returns why it was refused, or null.
 */
export async function redeemInvite(token: string, email: string, grant: () => Promise<string>): Promise<string | null> {
  const ref = col().doc(idOf(token));
  const refusal = await adminDb().runTransaction(async (tx) => {
    const invite = ((await tx.get(ref)).data() as Invite | undefined) ?? null;
    const no = inviteRefusal(invite, email);
    if (!no) tx.update(ref, { usedAt: Date.now() });
    return no;
  });
  if (refusal) return refusal;
  let uid: string;
  try { uid = await grant(); } catch (e) { await ref.update({ usedAt: null }); throw e; }
  await ref.update({ usedBy: uid, ...CLOSED }).catch(() => { /* a note for the record; the account already works */ });
  return null;
}

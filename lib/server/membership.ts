import "server-only";
import { adminAuth } from "../firebase/admin";
import { isExistingMember } from "../access/invites";

// Who may use the app: an account whose token carries `member: true` (or `admin: true`). An accepted invitation sets
// it. Firebase lets anyone with the public web config create an account, so an account alone grants nothing.

export const hasAccess = (claims: Record<string, unknown> | undefined) => claims?.member === true || claims?.admin === true;

export async function grantMembership(uid: string): Promise<void> {
  const auth = adminAuth(), user = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, { ...(user.customClaims ?? {}), member: true });
}

/** For a token without the claim: it may be stale, or the account may predate invitations — mark those on first sight. */
export async function checkMembership(uid: string): Promise<boolean> {
  const user = await adminAuth().getUser(uid);
  if (user.disabled) return false;
  if (hasAccess(user.customClaims)) return true;
  if (!isExistingMember(user.metadata.creationTime, process.env.INVITE_ONLY_SINCE)) return false;
  await grantMembership(uid);
  return true;
}

import "server-only";
import { adminAuth } from "../firebase/admin";
import { isResponse, requireUser, type Member } from "./auth";

/** The caller when they may edit text (an editor or an admin), else the Response to send back. The account itself is
 *  read, not just the token, so removing the role takes effect at once. */
export async function requireEditor(req: Request): Promise<Member | Response> {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const account = await adminAuth().getUser(user.uid).catch(() => null);
  if (!account) return new Response("Couldn't check your access. Try again.", { status: 503 });
  const c = account.customClaims;
  return !account.disabled && (c?.editor === true || c?.admin === true) ? user : new Response("Editors only.", { status: 403 });
}

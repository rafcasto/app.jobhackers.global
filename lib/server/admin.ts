import "server-only";
import { requireUser, isResponse, type Member } from "./auth";

/** The caller when they are an admin, else the Response to send back. */
export async function requireAdmin(req: Request): Promise<Member | Response> {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  return user.claims.admin === true ? user : new Response("Admins only.", { status: 403 });
}

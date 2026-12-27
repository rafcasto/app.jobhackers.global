import { requireUser, isResponse } from "@/lib/server/auth";

export const runtime = "nodejs";

// Asked once by the browser when a session's token has no `member` claim. requireUser does the work: it marks an
// account that predates invitations as a member, or answers 403.
export async function POST(req: Request) {
  const user = await requireUser(req);
  return isResponse(user) ? user : Response.json({ ok: true });
}

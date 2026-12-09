import { requireUser, isResponse } from "@/lib/server/auth";
import { syncReplies } from "@/lib/server/mail/store";

export const runtime = "nodejs";
export const maxDuration = 300;

// "Check for replies" on Follow-ups: read every mail thread the member started here and record new replies.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  try { return Response.json(await syncReplies(user.uid)); }
  catch (e) { return new Response(e instanceof Error ? e.message : "Couldn't check for replies.", { status: 500 }); }
}

import { requireUser, isResponse } from "@/lib/server/auth";
import { syncReplies } from "@/lib/server/mail/store";

export const runtime = "nodejs";
export const maxDuration = 300;

// "Check for replies" on Follow-ups: read every mail thread the member started here and record new replies.
// With `contactIds` ("Fetch mail" on an application): those contacts' addresses are searched again over the full
// look-back, as if new — for mail that came before they were saved, or before an address was corrected.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const b = (await req.json().catch(() => ({}))) as { contactIds?: unknown };
  const contactIds = Array.isArray(b.contactIds) ? b.contactIds.filter((x): x is string => typeof x === "string").slice(0, 50) : [];
  try { return Response.json(await syncReplies(user.uid, { refetchContactIds: contactIds })); }
  catch (e) { return new Response(e instanceof Error ? e.message : "Couldn't check for replies.", { status: 500 }); }
}

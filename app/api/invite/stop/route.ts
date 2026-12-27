import { stopReminders } from "@/lib/server/inviteEmails";

export const runtime = "nodejs";

// "Stop these reminders": the button on /invite/stop/{id}, and the one-click unsubscribe mail apps offer. POST only, so
// a scanner opening the links in an email stops nothing. The id is the invitation's own unguessable key.
export async function POST(req: Request) {
  const url = new URL(req.url), id = url.searchParams.get("id") ?? "";
  await stopReminders(id);
  if (url.searchParams.get("page") !== "1") return new Response(null, { status: 200 });
  return new Response(null, { status: 303, headers: { location: `/invite/stop/${encodeURIComponent(id)}?done=1` } });
}

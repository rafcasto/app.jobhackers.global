import { sendDueInviteEmails } from "@/lib/server/inviteEmails";

export const runtime = "nodejs";
export const maxDuration = 300;

// The invitation countdown: Vercel Cron calls this hourly (vercel.json) and every reminder that has come due is sent.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed.", { status: 401 });
  const out = await sendDueInviteEmails(240_000);
  console.info(JSON.stringify({ at: "cron.invite-emails", ...out }));
  return Response.json(out);
}

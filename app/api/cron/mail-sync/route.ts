import { membersWithMailboxes, syncReplies } from "@/lib/server/mail/store";

export const runtime = "nodejs";
export const maxDuration = 300;

// Reply tracking without a click: Vercel Cron calls this hourly (vercel.json) and every member with a linked mailbox
// has their mail threads checked. Members run one by one until the budget is spent; the rest go next hour.
const BUDGET_MS = 240_000;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed.", { status: 401 });
  const started = Date.now();
  const uids = await membersWithMailboxes();
  // Rotate the start so a large list doesn't always starve the same members.
  const offset = new Date().getUTCHours() % Math.max(1, uids.length);
  const order = [...uids.slice(offset), ...uids.slice(0, offset)];
  let ran = 0, found = 0;
  for (const uid of order) {
    if (Date.now() - started > BUDGET_MS) break;
    try { const r = await syncReplies(uid); found += r.found; } catch { /* next member */ }
    ran++;
  }
  console.info(JSON.stringify({ at: "cron.mail-sync", members: uids.length, ran, found, ms: Date.now() - started }));
  return Response.json({ members: uids.length, ran, found });
}

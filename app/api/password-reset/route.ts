import { after } from "next/server";
import { isEmail, normalizeEmail } from "@/lib/access/invites";
import { appOrigin } from "@/lib/server/mail/origin";
import { sendPasswordReset } from "@/lib/server/passwordReset";
import { resendConfigured } from "@/lib/server/resend";

export const runtime = "nodejs";
export const maxDuration = 30;

// "Forgot password?" Public. It answers before looking the address up, so neither the answer nor the time it takes
// tells anyone who has an account. 503 means this site can't send email: the page then asks Firebase to send its own.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { email?: unknown } | null;
  const email = normalizeEmail(body?.email);
  if (!isEmail(email)) return new Response("Enter your email address.", { status: 400 });
  if (!resendConfigured() || !process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) return new Response("Email isn't set up.", { status: 503 });
  const origin = appOrigin(req);
  after(async () => {
    try {
      const result = await sendPasswordReset(email, origin);
      if (result !== "sent") console.log(JSON.stringify({ at: "password.reset", result }));
    } catch (e) { console.error(JSON.stringify({ at: "password.reset", error: e instanceof Error ? e.message : String(e) })); }
  });
  return Response.json({ ok: true });
}

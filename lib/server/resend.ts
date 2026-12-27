import "server-only";
import type { RenderedEmail } from "../access/inviteEmails";

// Resend's one call this app makes. https://resend.com/docs/api-reference/emails/send-email

export const resendConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.RESEND_FROM;

/** Throws with a sentence an admin can act on. `key` makes a retry of the same email safe: Resend sends it once. */
export async function sendWithResend(to: string, mail: RenderedEmail, opts: { key?: string; stopPost?: string } = {}): Promise<void> {
  if (!resendConfigured()) throw new Error("Email isn't set up: RESEND_API_KEY and RESEND_FROM are missing where this site runs.");
  const from = process.env.RESEND_FROM!;
  const res = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", ...(opts.key ? { "idempotency-key": opts.key } : {}) },
    body: JSON.stringify({
      from: from.includes("<") ? from : `JobHackers <${from}>`, to: [to], subject: mail.subject, html: mail.html, text: mail.text,
      ...(opts.stopPost ? { headers: { "List-Unsubscribe": `<${opts.stopPost}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
    }),
  });
  // 409: this key was already accepted, so the email is out.
  if (res.ok || (res.status === 409 && opts.key)) return;
  const why = (await res.json().catch(() => null) as { message?: string } | null)?.message;
  throw new Error(`Resend refused the email (${res.status})${why ? `: ${why}` : ""}`);
}

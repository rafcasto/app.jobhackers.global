// Password reset: the email, the link in it, and how often one may be asked for. No I/O, so it can be tested.
// The server half is lib/server/passwordReset.ts.

import { button, COPY, emailPage, esc, paragraphs, plain, type RenderedEmail } from "./emailLayout";
import type { EmailTemplate } from "./inviteEmails";
import { fillTokens } from "@/lib/text/types";

const MINUTE = 60_000;
export const MIN_PASSWORD = 8;

/** Firebase's link opens Firebase's own page. Keep its one-time code and open ours instead. */
export function resetLink(firebaseLink: string, origin: string): string {
  const code = new URL(firebaseLink).searchParams.get("oobCode");
  if (!code) throw new Error("Firebase returned a reset link without a code.");
  return `${origin}/reset-password?mode=resetPassword&oobCode=${encodeURIComponent(code)}`;
}

/** One email a minute, five an hour. The requests still counted, with this one added; null when it is too many. */
export function allowReset(sentAt: number[], now = Date.now()): number[] | null {
  const recent = sentAt.filter((t) => t > now - 60 * MINUTE);
  if (recent.length >= 5 || recent.some((t) => t > now - MINUTE)) return null;
  return [...recent, now];
}

export const RESET_PLACEHOLDERS = { first_name: "their first name, or “there”" } as const;
/** What it says until an editor rewords it. How long the link works, and the small print, are facts: they stay below. */
export const RESET_TEMPLATE: EmailTemplate = {
  subject: "Reset your JobHackers password",
  heading: "Let's get you back in",
  body: "Hi {{first_name}},\n\nSomeone asked to reset the password for your JobHackers account. If that was you, choose a new one with the button below.",
  button: "Choose a new password",
};

export function renderResetEmail({ firstName, email, link, origin }: { firstName: string; email: string; link: string; origin: string }, t: EmailTemplate = RESET_TEMPLATE): RenderedEmail {
  // The name is the member's own text: no line breaks or ** from it.
  const name = firstName.replace(/[\s*]+/g, " ").trim().slice(0, 60) || "there";
  const fill = (s: string) => fillTokens(s, { first_name: name });
  const subject = fill(t.subject), heading = fill(t.heading), label = fill(t.button);
  const body = `${fill(t.body)}\n\n**The link works once and expires in 1 hour.**`;
  const ignore = "Didn't ask for this? You can ignore this email. Your password stays the same.";
  const google = "Do you sign in with Google? You don't need a password: choose “Continue with Google” on the sign-in page.";
  const why = `This was sent to ${email} because a password reset was requested at JobHackers.`;
  const small = `margin:16px 0 0;${COPY};font-size:14px;line-height:1.6;color:#6b7280`;
  return {
    subject,
    html: emailPage({
      subject, heading, origin,
      content: `${paragraphs(body)}
<div style="padding:8px 0 12px">${button(label, link)}</div>
<p style="${small}">${esc(ignore)}</p>
<p style="${small}">${esc(google)}</p>
<p style="${small};word-break:break-all">Button not working? Paste this into your browser:<br><a href="${esc(link)}" style="color:#6b7280">${esc(link)}</a></p>`,
      footer: esc(why),
    }),
    text: `${heading}\n\n${plain(body)}\n\n${label}: ${link}\n\n${ignore}\n\n${google}\n\n${why}\n`,
  };
}

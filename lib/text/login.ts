import type { TextDef } from "./types";

// The sign-in page's editable text. Not here on purpose: the Google button (its wording follows Google's rules), the
// Privacy and Terms links, and the error messages the server shares.
const t = (where: string, original: string, max: number): TextDef => ({ where, original, max });

export const LOGIN_TEXT = {
  "login.tagline": t("Under the logo, on the sign-in, invitation and new-password pages", "Apply better to fewer.", 60),
  "login.title": t("Sign-in heading", "Sign in", 40),
  "login.email": t("Email field label", "Email", 40),
  "login.password": t("Password field label", "Password", 40),
  "login.submit": t("Sign-in button", "Sign in", 30),
  "login.busy": t("Button while it works", "One moment…", 30),
  "login.or": t("Between the two buttons", "or", 20),
  "login.forgot": t("Link to reset the password", "Forgot password?", 40),
  "login.footer": t("Under the card", "For JobHackers Global members. New here? Open the invitation link you were sent.", 160),
  "login.reset-title": t("Reset heading", "Reset your password", 40),
  "login.reset-intro": t("Under the reset heading", "We’ll email you a link to choose a new one.", 140),
  "login.reset-submit": t("Reset button", "Send the link", 30),
  "login.reset-back": t("Link back to sign-in", "← Back to sign in", 40),
  "login.sent": t("After asking for a reset", "If {{email}} has an account, the link is on its way. It works for 1 hour.", 200),
  "login.sent-help": t("After asking for a reset, before the link", "Nothing after a minute? Check your spam folder, then", 140),
  "login.sent-again": t("Link to send the reset again", "send it again", 40),
} as const satisfies Record<string, TextDef>;

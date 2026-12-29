import type { TextDef } from "./types";

// The pages an emailed link opens. Not here on purpose: the Google button, the terms agreement, how long a password must
// be, how long a link lasts, and why an invitation can't be used (the server sends those same sentences).
const t = (where: string, original: string, max: number): TextDef => ({ where, original, max });

export const INVITE_TEXT = {
  "invite.title": t("Create an account, heading", "Create your account", 40),
  "invite.intro": t("Under the heading", "You’ve been invited to JobHackers. Use the email address you were invited with.", 160),
  "invite.or": t("Between Google and the form", "or", 20),
  "invite.email": t("Email field label", "Email", 40),
  "invite.password": t("Password field label", "Choose a password", 40),
  "invite.submit": t("Button", "Create account", 30),
  "invite.busy": t("Button while it works", "One moment…", 30),
  "invite.sign-in": t("Link under the button", "Already have an account? Sign in", 60),
  "invite.member-title": t("Already signed in, heading", "You’re already signed in", 40),
  "invite.member-body": t("Already signed in, text", "You’re using {{email}}. To use this invitation for someone else, sign out first.", 180),
  "invite.member-open": t("Already signed in, button", "Open JobHackers", 30),
  "invite.member-sign-out": t("Already signed in, second button", "Sign out", 30),
  "invite.dead-title": t("Link that can’t be used, heading", "This link can’t be used", 40),
  "invite.dead-sign-in": t("Link that can’t be used, button", "Sign in", 30),
  "invite.stop-title": t("Stop reminders, heading", "Stop the reminders?", 40),
  "invite.stop-body": t("Stop reminders, text", "You won't get any more emails counting down to your invitation's last day. The invitation itself still works.", 220),
  "invite.stop-submit": t("Stop reminders, button", "Stop reminders", 30),
  "invite.stopped-title": t("Reminders stopped, heading", "Reminders stopped", 40),
  "invite.stopped-body": t("Reminders stopped, text", "You won't get any more reminders. Your invitation link still works until it expires.", 220),
} as const satisfies Record<string, TextDef>;

export const PASSWORD_TEXT = {
  "password.title": t("Heading", "Choose a new password", 40),
  "password.for": t("Under the heading", "For {{email}}", 60),
  "password.label": t("Password field label", "New password", 30),
  "password.show": t("Link that shows the password", "Show", 12),
  "password.hide": t("Link that hides the password", "Hide", 12),
  "password.submit": t("Button", "Save and sign in", 30),
  "password.busy": t("Button while it works", "One moment…", 30),
  "password.checking": t("While the link is checked", "Checking your link…", 60),
  "password.failed-title": t("No connection, heading", "We couldn’t check your link", 40),
  "password.failed-body": t("No connection, text", "Check your connection and try again. Your link hasn’t been used.", 180),
  "password.failed-retry": t("No connection, button", "Try again", 30),
  "password.dead-title": t("Link that can’t be used, heading", "This link can’t be used", 40),
  "password.dead-help": t("Link that can’t be used, end of the text", "If you asked for more than one, open the newest email.", 160),
  "password.dead-again": t("Link that can’t be used, button", "Send me a new link", 30),
  "password.dead-back": t("Link that can’t be used, link", "Back to sign in", 40),
} as const satisfies Record<string, TextDef>;

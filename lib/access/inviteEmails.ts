// The invitation emails: a welcome and four countdown reminders over the link's 14 days. When each is due, what it says
// until an admin edits it, and how it is drawn. No I/O, so the admin's preview and the email sent are the same code.

import { INVITE_DAYS, inviteState, type Invite } from "./invites";

const DAY = 86_400_000;

export const STEPS = [
  { key: "welcome", day: 0, label: "Welcome" },
  { key: "day4", day: 4, label: "Day 4" },
  { key: "day7", day: 7, label: "Day 7" },
  { key: "day11", day: 11, label: "Day 11" },
  { key: "day13", day: 13, label: "Day 13" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];
export const isStepKey = (v: unknown): v is StepKey => STEPS.some((s) => s.key === v);

export interface EmailTemplate { subject: string; heading: string; body: string; button: string }
export type EmailTemplates = Record<StepKey, EmailTemplate>;

export const DEFAULT_TEMPLATES: EmailTemplates = {
  welcome: {
    subject: "You're in! Your JobHackers invite is here 🎉",
    heading: "You're in. Let's go!",
    body: "Hi {{first_name}},\n\nWelcome to JobHackers! Your job search just got its own command centre.\n\nFind roles that fit, tailor your CV and cover letter, and always know who to follow up with. Fewer applications. Better ones.\n\nYour personal invite is ready, and **the countdown is on: you have {{days_left}} to claim it.**",
    button: "Create my account",
  },
  day4: {
    subject: "{{days_left}} left: your workspace is waiting",
    heading: "Your workspace is ready when you are",
    body: "Hi {{first_name}},\n\nYour JobHackers invite is still open, and there's a lot waiting behind it.\n\nBring your CV, tell it the roles you want, and see jobs scored against **your** profile. No more guessing which ones deserve your evening.\n\n**{{days_left}} to go.** Why not start today?",
    button: "Set up my workspace",
  },
  day7: {
    subject: "Halfway there: {{days_left}} to claim your spot",
    heading: "Halfway through the countdown!",
    body: "Hi {{first_name}},\n\nHalf your invite time is gone, but your spot is still yours.\n\nPicture your whole search on one board: every application, every contact, every follow-up, with a clear next step. That's what's on the other side of this button.\n\n**You have {{days_left}} left.** Let's make them count.",
    button: "Claim my spot",
  },
  day11: {
    subject: "{{days_left}} left. Let's get you in!",
    heading: "{{days_left}} left!",
    body: "Hi {{first_name}},\n\nThe clock is ticking. Your invite closes on **{{expiry_date}}**.\n\nCreating your account is quick: use this email address with Google or a password, and you're in.\n\nYour next interview starts with a better application. Let's go get it!",
    button: "Get me in",
  },
  day13: {
    subject: "Last call: your link expires tomorrow",
    heading: "Last call!",
    body: "Hi {{first_name}},\n\nThis is it. **Your invite expires tomorrow**, and this is the last reminder we'll send.\n\nOne click, one account, and your job search has a home.\n\nWe'd love to see you inside!",
    button: "Join before it closes",
  },
};

// ---- When ----
type Progress = Pick<Invite, "createdAt" | "expiresAt" | "usedAt" | "cancelledAt" | "emailStep" | "remindersStoppedAt">;

/** When the email after `step` goes out; null after the last, or when the person asked for no reminders. */
export function nextEmailAt(i: Pick<Invite, "createdAt" | "remindersStoppedAt">, step: number): number | null {
  const next = STEPS[step + 1];
  if (!next || (step >= 0 && i.remindersStoppedAt)) return null;
  return i.createdAt + next.day * DAY;
}

/** The email to send now, or null. After an outage only the latest is sent, never a burst; the welcome always comes first. */
export function dueStep(i: Progress, now = Date.now()): number | null {
  if (inviteState(i, now) !== "pending") return null;
  const sent = i.emailStep ?? -1;
  if (sent < 0) return 0;
  if (i.remindersStoppedAt) return null;
  let due: number | null = null;
  STEPS.forEach((s, n) => { if (n > sent && i.createdAt + s.day * DAY <= now) due = n; });
  return due;
}

// ---- What ----
export const PLACEHOLDERS = { first_name: "their first name, or “there”", days_left: "e.g. “3 days”", expiry_date: "e.g. “11 January”" } as const;
const LIMITS: Record<keyof EmailTemplate, number> = { subject: 150, heading: 120, body: 4000, button: 40 };
const TOKEN = /\{\{\s*(\w+)\s*\}\}/g;

/** A template an admin sent, cleaned, or a sentence saying what to fix. */
export function parseTemplate(v: unknown): EmailTemplate | string {
  const src = (v ?? {}) as Record<string, unknown>, out = {} as EmailTemplate;
  for (const k of Object.keys(LIMITS) as (keyof EmailTemplate)[]) {
    const raw = typeof src[k] === "string" ? (src[k] as string).replace(/\r\n?/g, "\n").trim() : "";
    const text = k === "body" ? raw : raw.replace(/\s+/g, " ");
    if (!text) return `The ${k} can't be empty.`;
    if (text.length > LIMITS[k]) return `The ${k} is over ${LIMITS[k]} characters.`;
    for (const [whole, name] of text.matchAll(TOKEN)) if (!Object.hasOwn(PLACEHOLDERS, name)) return `${whole} isn't something the email can fill in. Use ${Object.keys(PLACEHOLDERS).map((p) => `{{${p}}}`).join(", ")}.`;
    out[k] = text;
  }
  return out;
}

export interface EmailData { firstName: string; email: string; expiresAt: number; link: string; stopUrl: string; origin: string }
export interface RenderedEmail { subject: string; html: string; text: string }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderEmail(t: EmailTemplate, d: EmailData, now = Date.now()): RenderedEmail {
  const n = Math.max(1, Math.ceil((d.expiresAt - now) / DAY));
  const values: Record<string, string> = {
    first_name: d.firstName || "there",
    days_left: `${n} day${n === 1 ? "" : "s"}`,
    expiry_date: new Date(d.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }),
  };
  const fill = (s: string) => s.replace(TOKEN, (whole, k: string) => values[k] ?? whole);
  const subject = fill(t.subject), heading = fill(t.heading), body = fill(t.body), button = fill(t.button);
  const display = "font-family:Poppins,'Helvetica Neue',Arial,sans-serif", copy = "font-family:Roboto,'Helvetica Neue',Arial,sans-serif";
  const paragraphs = body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;${copy};font-size:16px;line-height:1.6;color:#3b4050">${esc(p).replace(/\*\*(.+?)\*\*/g, '<strong style="color:#191c27">$1</strong>').replace(/\n/g, "<br>")}</p>`).join("");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f5fa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5fa"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 24px"><img src="${esc(d.origin)}/logo-jobhackers.png" width="150" alt="JobHackers" style="display:block;border:0;width:150px;height:auto"></td></tr>
<tr><td style="background:#ffffff;border:1px solid #e6e8ef;border-top:4px solid #e12120;border-radius:12px;padding:32px 28px">
<h1 style="margin:0 0 20px;${display};font-size:28px;line-height:1.25;font-weight:700;color:#191c27">${esc(heading)}</h1>
${paragraphs}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td align="center" style="background:#fdf1f2;border-radius:8px;padding:18px">
<div style="${display};font-size:32px;line-height:1.1;font-weight:700;color:#c41b1a">${values.days_left}</div>
<div style="${copy};font-size:14px;line-height:1.5;color:#3b4050;padding-top:4px">left to join. Your link expires on ${values.expiry_date}.</div>
</td></tr></table>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td align="center" bgcolor="#e12120" style="border-radius:999px"><a href="${esc(d.link)}" style="display:inline-block;padding:15px 34px;${display};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none">${esc(button)}</a></td></tr></table>
<p style="margin:24px 0 0;${copy};font-size:14px;line-height:1.6;color:#6b7280;text-align:center">Sign up with this email address: ${esc(d.email)}.<br>The link works once, and only for you.</p>
</td></tr>
<tr><td align="center" style="padding:24px 12px 0;${copy};font-size:12px;line-height:1.6;color:#6b7280">You got this because JobHackers Global invited you to the JobHackers app.<br><a href="${esc(d.stopUrl)}" style="color:#6b7280;text-decoration:underline">Stop these reminders</a></td></tr>
</table></td></tr></table></body></html>`;

  const text = `${heading}\n\n${body.replace(/\*\*(.+?)\*\*/g, "$1")}\n\n${button}: ${d.link}\n\n${values.days_left} left to join. Your link expires on ${values.expiry_date}.\nSign up with this email address: ${d.email}. The link works once, and only for you.\n\nYou got this because JobHackers Global invited you to the JobHackers app.\nStop these reminders: ${d.stopUrl}\n`;
  return { subject, html, text };
}

/** Made-up details for the preview and the test email, as they would be on that step's day. */
export function sampleData(step: StepKey, origin: string, email: string, now = Date.now()): EmailData {
  const day = STEPS.find((s) => s.key === step)!.day;
  return { firstName: "Alex", email, expiresAt: now + (INVITE_DAYS - day) * DAY, link: `${origin}/login`, stopUrl: `${origin}/login`, origin };
}

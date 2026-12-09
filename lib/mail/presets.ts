// Mailbox settings for providers without a "Sign in with…" button: connect with IMAP (read) + SMTP (send) and an app
// password. Microsoft turned off password sign-in for Outlook.com and Microsoft 365, so Outlook always uses OAuth.

export interface ServerSettings { host: string; port: number; secure: boolean }
export interface ImapPreset { id: string; label: string; imap: ServerSettings; smtp: ServerSettings; help: string; helpUrl?: string }

export const IMAP_PRESETS: ImapPreset[] = [
  { id: "gmail", label: "Gmail (app password)", imap: { host: "imap.gmail.com", port: 993, secure: true }, smtp: { host: "smtp.gmail.com", port: 465, secure: true }, help: "Needs 2-Step Verification on, then an app password. Prefer the Gmail button when it's available.", helpUrl: "https://myaccount.google.com/apppasswords" },
  { id: "yahoo", label: "Yahoo Mail", imap: { host: "imap.mail.yahoo.com", port: 993, secure: true }, smtp: { host: "smtp.mail.yahoo.com", port: 465, secure: true }, help: "Account security → Generate app password.", helpUrl: "https://login.yahoo.com/account/security" },
  { id: "icloud", label: "iCloud Mail", imap: { host: "imap.mail.me.com", port: 993, secure: true }, smtp: { host: "smtp.mail.me.com", port: 587, secure: false }, help: "appleid.apple.com → Sign-In and Security → App-Specific Passwords. Username is your iCloud address.", helpUrl: "https://appleid.apple.com/account/manage" },
  { id: "zoho", label: "Zoho Mail", imap: { host: "imap.zoho.com", port: 993, secure: true }, smtp: { host: "smtp.zoho.com", port: 465, secure: true }, help: "Turn IMAP on in Zoho Mail settings; with 2FA, use an app password. EU accounts: imap.zoho.eu / smtp.zoho.eu." },
  { id: "fastmail", label: "Fastmail", imap: { host: "imap.fastmail.com", port: 993, secure: true }, smtp: { host: "smtp.fastmail.com", port: 465, secure: true }, help: "Settings → Privacy & Security → App passwords (IMAP + SMTP access)." },
  { id: "aol", label: "AOL Mail", imap: { host: "imap.aol.com", port: 993, secure: true }, smtp: { host: "smtp.aol.com", port: 465, secure: true }, help: "Account security → Generate app password." },
  { id: "gmx", label: "GMX", imap: { host: "imap.gmx.com", port: 993, secure: true }, smtp: { host: "mail.gmx.com", port: 587, secure: false }, help: "Turn on POP3/IMAP access in GMX settings first." },
  { id: "custom", label: "Other / custom domain", imap: { host: "", port: 993, secure: true }, smtp: { host: "", port: 465, secure: true }, help: "Your host (cPanel, Namecheap, GoDaddy, Hostinger, IONOS…) lists these under email client settings." },
];

export const ALLOWED_PORTS = { imap: [993, 143], smtp: [465, 587, 25, 2525] } as const;

/** A best guess from the address — the preset whose name matches its domain, else custom. */
export function presetFor(email: string): ImapPreset {
  const d = (email.split("@")[1] ?? "").toLowerCase();
  const by: Record<string, string> = { "gmail.com": "gmail", "googlemail.com": "gmail", "yahoo.com": "yahoo", "ymail.com": "yahoo", "icloud.com": "icloud", "me.com": "icloud", "mac.com": "icloud", "zoho.com": "zoho", "fastmail.com": "fastmail", "aol.com": "aol", "gmx.com": "gmx", "gmx.net": "gmx" };
  return IMAP_PRESETS.find((p) => p.id === by[d]) ?? IMAP_PRESETS[IMAP_PRESETS.length - 1];
}

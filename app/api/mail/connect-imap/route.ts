import { requireUser, isResponse } from "@/lib/server/auth";
import { isEmail } from "@/lib/mail/mime";
import { providerOffered } from "@/lib/mail/types";
import type { ServerSettings } from "@/lib/mail/presets";
import { MailAuthError } from "@/lib/server/mail/providers";
import { HostRefused, checkPorts, verifyImap, type ImapCreds } from "@/lib/server/mail/imap";
import { saveImapConnection } from "@/lib/server/mail/store";

export const runtime = "nodejs";
export const maxDuration = 60;

// Link any other mailbox: IMAP + SMTP settings and an app password. Both servers are logged in to before anything is
// saved; the password is stored sealed (lib/server/mail/crypto.ts) and never sent back to the browser.

function server(v: unknown, fallbackPort: number): ServerSettings | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const host = typeof o.host === "string" ? o.host.trim().toLowerCase() : "";
  const port = Number(o.port) || fallbackPort;
  return host ? { host, port, secure: typeof o.secure === "boolean" ? o.secure : port === 993 || port === 465 } : null;
}

export async function POST(req: Request) {
  if (!providerOffered("imap")) return new Response("Connecting other mailboxes isn't available.", { status: 403 });
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const login = typeof b.user === "string" && b.user.trim() ? b.user.trim() : email;
  const pass = typeof b.pass === "string" ? b.pass.replace(/\s+/g, "") : ""; // app passwords are often shown with spaces
  const imap = server(b.imap, 993), smtp = server(b.smtp, 465);
  if (!isEmail(email)) return new Response("That email address doesn't look right.", { status: 400 });
  if (!pass) return new Response("Paste the app password.", { status: 400 });
  if (!imap || !smtp) return new Response("Fill in both the incoming (IMAP) and outgoing (SMTP) server.", { status: 400 });
  const creds: ImapCreds = { kind: "imap", email, user: login, pass, imap, smtp };
  try {
    checkPorts(creds);
    await verifyImap(creds);
    await saveImapConnection(user.uid, creds);
    return Response.json({ ok: true, email });
  } catch (e) {
    const status = e instanceof MailAuthError ? 401 : e instanceof HostRefused ? 400 : 502;
    return new Response(e instanceof Error ? e.message : "Couldn't connect.", { status });
  }
}

// Pure helpers for mail: building the RFC 822 message Gmail's API sends, reading addresses, and cutting the quoted
// history off a reply so the thread shows what the person actually wrote. No I/O — tested in tests/mail.test.ts.

/** "Jane Doe <jane@acme.com>" → "jane@acme.com" (lowercased). A bare address passes through. */
export function addressOf(header: string | null | undefined): string {
  if (!header) return "";
  const m = header.match(/<([^>]+)>/);
  return (m ? m[1] : header).trim().toLowerCase();
}

/** Every address in an address-list header ("A <a@x.com>, b@y.com"), lowercased, de-duplicated. */
export function addressesIn(header: string | null | undefined): string[] {
  return [...new Set((header ?? "").match(/[^\s<>,;"']+@[^\s<>,;"']+\.[^\s<>,;"']+/g)?.map((a) => a.toLowerCase()) ?? [])];
}

/** "Jane Doe <jane@acme.com>" → "Jane Doe"; a bare address → "". */
export function displayName(header: string | null | undefined): string {
  const h = (header ?? "").trim();
  const i = h.indexOf("<");
  return i > 0 ? h.slice(0, i).replace(/^["'\s]+|["'\s]+$/g, "").trim() : "";
}

export const isEmail = (v: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v.trim());

/** RFC 2047 encoded-word for a header with non-ASCII text. */
function encodeHeader(v: string): string {
  return /^[\x00-\x7F]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, "utf8").toString("base64")}?=`;
}

const clean = (v: string) => v.replace(/[\r\n]+/g, " ").trim();

export interface MailAttachment { filename: string; contentType: string; data: Uint8Array }
export interface Rfc822Input { from: string; to: string; subject: string; body: string; inReplyTo?: string | null; references?: string | null; attachments?: MailAttachment[] }

const b64Lines = (buf: Uint8Array | Buffer) => Buffer.from(buf).toString("base64").replace(/.{76}/g, "$&\r\n");
/** A filename safe in a header: no quotes, slashes or line breaks; non-ASCII as an RFC 2231 parameter. */
function fileParam(name: string, key: "name" | "filename"): string {
  const clean = name.replace(/[\r\n"\\/]+/g, " ").trim().slice(0, 150) || "attachment";
  return /^[\x20-\x7E]*$/.test(clean) ? `${key}="${clean}"` : `${key}*=UTF-8''${encodeURIComponent(clean)}`;
}

/** The RFC 822 message: plain text, or multipart/mixed when there are attachments. */
export function buildRfc822(m: Rfc822Input, boundary = `jh-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`): string {
  const headers = [
    `From: ${clean(m.from)}`,
    `To: ${clean(m.to)}`,
    `Subject: ${encodeHeader(clean(m.subject))}`,
    "MIME-Version: 1.0",
  ];
  if (m.inReplyTo) headers.push(`In-Reply-To: ${clean(m.inReplyTo)}`);
  if (m.references || m.inReplyTo) headers.push(`References: ${clean(m.references || m.inReplyTo || "")}`);
  const text = b64Lines(Buffer.from(m.body.replace(/\r?\n/g, "\r\n"), "utf8"));
  if (!m.attachments?.length) {
    return `${[...headers, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64"].join("\r\n")}\r\n\r\n${text}`;
  }
  const parts = [
    `--${boundary}\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${text}`,
    ...m.attachments.map((a) => `--${boundary}\r\nContent-Type: ${clean(a.contentType)}; ${fileParam(a.filename, "name")}\r\nContent-Disposition: attachment; ${fileParam(a.filename, "filename")}\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64Lines(a.data)}`),
  ];
  return `${[...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`].join("\r\n")}\r\n\r\n${parts.join("\r\n")}\r\n--${boundary}--\r\n`;
}

/** The message, base64url-encoded, as Gmail's users.messages.send takes it in `raw`. */
export function buildRawMessage(m: Rfc822Input): string {
  return Buffer.from(buildRfc822(m), "utf8").toString("base64url");
}

/** "Re: " once, never "Re: Re: ". */
export function replySubject(subject: string | null | undefined): string {
  const s = (subject ?? "").trim();
  return /^re:/i.test(s) ? s : `Re: ${s}`;
}

/** The new part of a reply: everything above the quoted history ("On … wrote:", "From: …", "-----Original Message-----", "> " lines). */
export function stripQuoted(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const markers = [
    /^\s*On .{3,200}wrote:\s*$/i,
    /^\s*El .{3,200}escribió:\s*$/i,
    /^\s*Le .{3,200}a écrit\s*:\s*$/i,
    /^\s*Am .{3,200}schrieb .*:\s*$/i,
    /^\s*-{2,}\s*Original Message\s*-{2,}\s*$/i,
    /^\s*_{10,}\s*$/,
    /^\s*From:\s.+$/i,
    /^\s*De:\s.+$/i,
  ];
  let cut = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (markers.some((r) => r.test(lines[i]))) { cut = i; break; }
    // A block of "> " quotes starts the history.
    if (/^\s*>/.test(lines[i]) && lines.slice(i).filter((l) => l.trim()).every((l) => /^\s*>/.test(l))) { cut = i; break; }
  }
  const out = lines.slice(0, cut).join("\n").trim();
  return out || text.trim();
}

/** Decode a Gmail body part (base64url). */
export const decodeB64Url = (data: string) => Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");

/** Text from HTML, roughly — when a message has no text/plain part. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n").trim();
}

/** The member's calendar day for a timestamp, in their zone when known. */
export function dayIn(ms: number, tz?: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  } catch { return new Date(ms).toISOString().slice(0, 10); }
}

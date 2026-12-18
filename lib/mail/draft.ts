// The email mode's draft as a sendable message. The mode writes (lib/modes/vendored.ts): an optional line to the member,
// the attachment checklist, `Subject: …`, then the body. Only the subject and body go out; what sits above the
// subject is for the member. Markdown emphasis is taken off, since the message goes out as plain text. Pure — tested in
// tests/mailDraft.test.ts.

const SUBJECT = /^\s*(?:[*_#>\s-]*)subject(?:[*_]*)\s*:\s*(?:[*_]*)\s*(.+?)\s*(?:[*_]*)\s*$/i;

/** Markdown → plain text, lightly: **bold**, _em_, `code`, [text](url) → "text (url)", fences and rules dropped. */
export function plainText(md: string): string {
  return md
    .replace(/\r\n/g, "\n")
    .replace(/^```[^\n]*\n?/gm, "")
    .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, t: string, u: string) => (t === u ? u : `${t} (${u})`))
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
    .replace(/(^|[^\w_])_(?!\s)([^_\n]+?)_(?!\w)/g, "$1$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface EmailDraft { subject: string; body: string; /** What sat above the subject (the checklist, a note to the member). */ preface: string }

export function parseEmailDraft(text: string): EmailDraft {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const i = lines.findIndex((l) => SUBJECT.test(l));
  if (i === -1) return { subject: "", body: plainText(text), preface: "" };
  const subject = plainText(lines[i].match(SUBJECT)![1]).replace(/^["“]|["”]$/g, "").trim();
  return { subject, body: plainText(lines.slice(i + 1).join("\n")), preface: plainText(lines.slice(0, i).join("\n")) };
}

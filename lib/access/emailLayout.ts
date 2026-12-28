// The frame every email this app sends is drawn in: logo, white card, red pill button, small print. No I/O.

export interface RenderedEmail { subject: string; html: string; text: string }

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const DISPLAY = "font-family:Poppins,'Helvetica Neue',Arial,sans-serif", COPY = "font-family:Roboto,'Helvetica Neue',Arial,sans-serif";

/** Plain text to paragraphs: a blank line starts a new one, **bold** is bold, everything else is escaped. */
export const paragraphs = (body: string) => body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;${COPY};font-size:16px;line-height:1.6;color:#3b4050">${esc(p).replace(/\*\*(.+?)\*\*/g, '<strong style="color:#191c27">$1</strong>').replace(/\n/g, "<br>")}</p>`).join("");
export const plain = (body: string) => body.replace(/\*\*(.+?)\*\*/g, "$1");

export const button = (label: string, href: string) => `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td align="center" bgcolor="#e12120" style="border-radius:999px"><a href="${esc(href)}" style="display:inline-block;padding:15px 34px;${DISPLAY};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`;

/** `content` and `footer` are HTML: escape what goes into them. */
export const emailPage = ({ subject, heading, content, footer, origin }: { subject: string; heading: string; content: string; footer: string; origin: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f5fa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5fa"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 24px"><img src="${esc(origin)}/logo-jobhackers.png" width="150" alt="JobHackers" style="display:block;border:0;width:150px;height:auto"></td></tr>
<tr><td style="background:#ffffff;border:1px solid #e6e8ef;border-top:4px solid #e12120;border-radius:12px;padding:32px 28px">
<h1 style="margin:0 0 20px;${DISPLAY};font-size:28px;line-height:1.25;font-weight:700;color:#191c27">${esc(heading)}</h1>
${content}
</td></tr>
<tr><td align="center" style="padding:24px 12px 0;${COPY};font-size:12px;line-height:1.6;color:#6b7280">${footer}</td></tr>
</table></td></tr></table></body></html>`;

import { escapeHtml, type PageFormat } from "./cvHtml";

// The saved cover letter (Markdown, from the cover mode) as one printable page — what the email attaches. A small,
// safe Markdown subset: paragraphs, headings, bullet and numbered lists, **bold**, _em_, links. Everything is escaped
// first; nothing from the text becomes markup except those. Pure — tested in tests/coverHtml.test.ts.

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, t: string, u: string) => `<a href="${u.replace(/"/g, "%22")}">${t}</a>`)
    .replace(/(\*\*|__)(.+?)\1/g, "<strong>$2</strong>")
    .replace(/(^|[^\w*])\*(?!\s)([^*]+?)\*(?!\w)/g, "$1<em>$2</em>")
    .replace(/(^|[^\w_])_(?!\s)([^_]+?)_(?!\w)/g, "$1<em>$2</em>");
}

export function markdownToHtml(md: string): string {
  const blocks = md.replace(/\r\n/g, "\n").replace(/^```[^\n]*$/gm, "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => {
    const lines = b.split("\n");
    if (/^#{1,6}\s/.test(b) && lines.length === 1) return `<h2>${inline(b.replace(/^#+\s+/, ""))}</h2>`;
    if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
    if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(b)) return "";
    return `<p>${lines.map(inline).join("<br>")}</p>`;
  }).join("\n");
}

export function renderCoverHtml(markdown: string, opts: { format?: PageFormat; title?: string } = {}): string {
  const size = opts.format === "letter" ? "letter" : "A4";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(opts.title ?? "Cover letter")}</title><style>
@page { size: ${size}; margin: 22mm 22mm 20mm; }
html { -webkit-print-color-adjust: exact; }
body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 11pt; line-height: 1.55; color: #1f2937; margin: 0; }
h2 { font-size: 13pt; margin: 0 0 10pt; color: #111827; }
p { margin: 0 0 10pt; }
ul, ol { margin: 0 0 10pt 16pt; padding: 0; }
li { margin: 0 0 4pt; }
a { color: #1f2937; }
</style></head><body>${markdownToHtml(markdown)}</body></html>`;
}

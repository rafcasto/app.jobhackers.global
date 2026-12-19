import { adminAuth } from "@/lib/firebase/admin";
import { htmlToMarkdown } from "@/lib/intake/docxMarkdown";

export const runtime = "nodejs";
export const maxDuration = 60;

// Intake, deterministic half (career-ops' intake.mjs): one document in, its text out. Born-digital
// PDFs carry a text layer; .docx is read as Markdown (headings, lists and tables kept — a cv.md or article-digest.md
// saved as Word stays parseable); .md / .txt and career-ops' .yml files (profile.yml, portals.yml) pass through as text. A scanned PDF
// with no text layer comes back empty and the member is told to paste instead — no OCR, as upstream.
// Nothing here is stored: the text goes back to the browser, which holds it until the member confirms.

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: Request) {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try { await auth.verifyIdToken(token); } catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return new Response("Send one file as `file`.", { status: 400 });
  if (file.size > MAX_BYTES) return new Response("That file is over 8 MB. Export a smaller PDF, or paste the text.", { status: 413 });

  const name = file.name || "document";
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    let text = "";
    if (ext === "pdf" || file.type === "application/pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(bytes);
      const out = await extractText(pdf, { mergePages: true });
      text = out.text;
      if (!text.trim()) return new Response(`${name} has no text layer (a scan or an image). Paste the text instead — OCR isn't offered.`, { status: 422 });
    } else if (ext === "docx" || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const mammoth = await import("mammoth");
      const html = (await mammoth.convertToHtml({ buffer: Buffer.from(bytes) })).value;
      text = htmlToMarkdown(html) || (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    } else if (["md", "txt", "tex", "markdown", "yml", "yaml"].includes(ext) || file.type.startsWith("text/")) {
      text = new TextDecoder("utf-8").decode(bytes);
    } else {
      return new Response(`${ext ? `.${ext}` : "That file type"} isn't read. Use .pdf, .docx, .md, .txt or .yml — or paste the text.`, { status: 415 });
    }
    text = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    return Response.json({ name, chars: text.length, text });
  } catch (e) {
    return new Response(`Couldn't read ${name}: ${e instanceof Error ? e.message : "unknown error"}`, { status: 422 });
  }
}

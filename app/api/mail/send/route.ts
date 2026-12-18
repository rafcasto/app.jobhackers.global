import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { isMailProvider, PROVIDER_LABEL } from "@/lib/mail/types";
import { HostRefused } from "@/lib/server/mail/imap";
import { isEmail, type MailAttachment } from "@/lib/mail/mime";
import { MailAuthError } from "@/lib/server/mail/providers";
import { sendAndRecord } from "@/lib/server/mail/store";
import { htmlsToPdfs } from "@/lib/server/chromium";
import { cvFileStem, experienceOrderProblem, renderCvHtml } from "@/lib/pdf/cvHtml";
import { renderCoverHtml } from "@/lib/pdf/coverHtml";
import { printedPayload } from "@/lib/pipeline/documents";
import { ATTACH_MAX_BYTES, attachmentType } from "@/lib/mail/attachments";
import type { Application, Touch, Workbook } from "@/lib/pipeline/types";

export const runtime = "nodejs";
// The CV and cover letter print in headless Chromium before the send.
export const maxDuration = 60;

const KINDS: Touch["kind"][] = ["outreach", "followup", "thankyou"];

// Send from the member's own mailbox — only ever on their click (a follow-up in the composer, or the Kit's email) — and
// record it as the outbound touch, so the cadence moves on exactly as "Mark sent" does. With `attach`, the application's
// CV and cover letter are printed here, the same way /api/pdf prints them, and go with it; `file` is one more file the
// member picked (an assessment), passed straight through — nothing is stored. Attachments send from Gmail only for now.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const to = typeof b.to === "string" ? b.to.trim() : "";
  const subject = typeof b.subject === "string" ? b.subject.trim().slice(0, 300) : "";
  const body = typeof b.body === "string" ? b.body.trim() : "";
  const at = typeof b.at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.at) ? b.at : new Date().toISOString().slice(0, 10);
  const kind = KINDS.includes(b.kind as Touch["kind"]) ? (b.kind as Touch["kind"]) : "followup";
  const applicationId = typeof b.applicationId === "string" && b.applicationId ? b.applicationId : null;
  const attach = (b.attach && typeof b.attach === "object" ? b.attach : {}) as { cv?: unknown; coverLetter?: unknown };
  const file = b.file && typeof b.file === "object" ? (b.file as { name?: unknown; data?: unknown }) : null;
  if (!isMailProvider(b.provider)) return new Response("Pick the mailbox to send from.", { status: 400 });
  if (!isEmail(to)) return new Response("That email address doesn't look right.", { status: 400 });
  if (!body) return new Response("Write the message first.", { status: 400 });
  if (body.length > 50_000) return new Response("That message is too long.", { status: 400 });
  if (!subject) return new Response("Add a subject.", { status: 400 });

  const wantsCv = attach.cv === true, wantsCover = attach.coverLetter === true;
  if ((wantsCv || wantsCover || file) && b.provider !== "gmail") return new Response("Attachments send from Gmail for now.", { status: 400 });

  let attachments: MailAttachment[] = [];
  try {
    attachments = await buildAttachments(user.uid, { applicationId, wantsCv, wantsCover, file, at });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "The attachments couldn't be prepared.", { status: e instanceof AttachError ? 422 : 502 });
  }

  try {
    const out = await sendAndRecord(user.uid, {
      provider: b.provider, to, subject, body, at, kind, attachments,
      contactId: typeof b.contactId === "string" ? b.contactId : "",
      applicationId,
    });
    return Response.json({ ...out, attachments: attachments.map((a) => a.filename) });
  } catch (e) {
    if (e instanceof HostRefused) return new Response(e.message, { status: 400 });
    if (e instanceof MailAuthError) return new Response(`${PROVIDER_LABEL[b.provider]} needs to be connected again (Settings › Email).`, { status: 409 });
    return new Response(e instanceof Error ? e.message : "Couldn't send.", { status: 502 });
  }
}

class AttachError extends Error {}

async function buildAttachments(uid: string, o: { applicationId: string | null; wantsCv: boolean; wantsCover: boolean; file: { name?: unknown; data?: unknown } | null; at: string }): Promise<MailAttachment[]> {
  const out: MailAttachment[] = [];
  if (o.wantsCv || o.wantsCover) {
    if (!o.applicationId) throw new AttachError("Attachments come from an application — open the email from one.");
    const db = adminDb();
    const [appSnap, wbSnap] = await Promise.all([db.doc(`users/${uid}/applications/${o.applicationId}`).get(), db.doc(`users/${uid}/workbook/sections`).get()]);
    const app = appSnap.data() as Application | undefined;
    if (!app) throw new AttachError("That application isn't there any more.");
    const workbook = (wbSnap.data() ?? {}) as Workbook;
    const htmls: { html: string; filename: string }[] = [];
    const candidate = workbook.contact?.name ?? "";
    if (o.wantsCv) {
      const payload = printedPayload(app, workbook["master-cv"]?.cv ?? "");
      if (!payload) throw new AttachError("No CV PDF on this application yet — make one in Kit › CV PDF.");
      const r = renderCvHtml(payload, { format: app.cvPdfFormat ?? undefined });
      const order = experienceOrderProblem(r.html);
      if (order) throw new AttachError(order);
      htmls.push({ html: r.html, filename: `${cvFileStem(payload.candidate?.name ?? candidate, app.company, o.at)}.pdf` });
    }
    if (o.wantsCover) {
      if (!app.coverLetter?.trim()) throw new AttachError("No cover letter saved on this application yet — draft one in Kit › Cover letter.");
      htmls.push({ html: renderCoverHtml(app.coverLetter, { format: app.cvPdfFormat ?? undefined, title: "Cover letter" }), filename: `${cvFileStem(candidate, app.company, o.at).replace(/^cv-/, "cover-letter-")}.pdf` });
    }
    const pdfs = await htmlsToPdfs(htmls.map((h) => h.html));
    pdfs.forEach((data, i) => out.push({ filename: htmls[i].filename, contentType: "application/pdf", data }));
  }
  if (o.file) {
    const name = typeof o.file.name === "string" ? o.file.name.trim() : "";
    const data = typeof o.file.data === "string" ? Buffer.from(o.file.data, "base64") : null;
    const type = attachmentType(name);
    if (!name || !data?.length) throw new AttachError("The file didn't come through — pick it again.");
    if (!type) throw new AttachError("That file type can't be attached. PDF, Word, text, images, spreadsheets, slides or a ZIP.");
    if (data.length > ATTACH_MAX_BYTES) throw new AttachError(`That file is over ${ATTACH_MAX_BYTES / 1024 / 1024} MB — share a link to it in the email instead.`);
    out.push({ filename: name.slice(0, 150), contentType: type, data });
  }
  return out;
}

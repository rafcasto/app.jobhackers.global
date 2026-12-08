"use client";

import MarkerAudit from "./kit/MarkerAudit";
import { useMemo, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, paths } from "@/lib/firestore/db";
import { paths as p2, useLiveDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Thread } from "@/lib/pipeline/cadence";
import { CONTACT_TYPE_LABEL } from "@/lib/pipeline/stages";
import type { Touch, Workbook } from "@/lib/pipeline/types";
import { runMode } from "@/lib/modes/client";
import { Mono, SectionHeading, fmtDate } from "./shared";

const LIMIT = 300;

// The composer: the thread so far, a draft the outreach mode writes on request (career-ops' contacto),
// a mono counter against LinkedIn's 300, and two buttons — Copy and Mark sent. Never a Send.
export default function ComposerSheet({ thread, pipeline, onClose }: { thread: Thread; pipeline: Pipeline; onClose: () => void }) {
  const { contact, application } = thread;
  const kind: Touch["kind"] = thread.nextKind ?? "followup";
  const [body, setBody] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? p2.workbook(pipeline.uid) : null);
  const over = body.length > LIMIT;

  const history = useMemo(() => [...thread.touches].sort((a, b) => b.at.localeCompare(a.at)), [thread.touches]);

  async function draft() {
    if (!pipeline.user) return;
    setDrafting(true); setError(null); setBody("");
    try {
      const token = await pipeline.user.getIdToken();
      const ask = [
        `Write the next message to ${contact.name} (${CONTACT_TYPE_LABEL[contact.type]}${contact.title ? `, ${contact.title}` : ""}) at ${contact.company}.`,
        application ? `Application: ${application.role}, current status ${application.state}, score ${application.score ?? "unscored"}.` : "",
        `Message kind: ${kind}.${thread.silentDays ? ` They have been silent ${thread.silentDays} days.` : ""}${thread.position ? ` This is ${thread.position}.` : ""}`,
        history.length ? `Thread so far (newest first):\n${history.slice(0, 4).map((t) => `- ${t.at} ${t.direction === "out" ? "me" : contact.name}: ${t.body || "(no text saved)"}`).join("\n")}` : "No previous messages.",
      ].filter(Boolean).join("\n");
      await runMode({ token, mode: "outreach", messages: [{ role: "user", content: ask }], context: { narrative: workbook?.contact, language: workbook?.language, headline: workbook?.headline, story: workbook?.story, competencies: workbook?.competencies, trueNorth: { roles: workbook?.roles, industry: workbook?.industry }, "voice-dna": workbook?.["voice-dna"] } }, (chunk) => setBody((b) => b + chunk));
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't draft."); }
    finally { setDrafting(false); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(body); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError("Couldn't copy — select the text and copy it."); }
  }

  async function markSent() {
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try {
      await createDoc(paths.touches(pipeline.uid), { contactId: contact.id, applicationId: application?.id ?? null, direction: "out", kind, at: pipeline.today, body: body.trim(), replyType: null });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); setBusy(false); }
  }

  return (
    <Sheet title={contact.name} eyebrow={`${contact.company} · ${CONTACT_TYPE_LABEL[contact.type]}`} description={application ? `${application.role} · ${application.state}` : undefined} size="lg" dock="right" onClose={onClose} dirty={body.trim().length > 0}
      footer={<SheetFooter primary={{ label: "Mark sent", onClick: markSent, disabled: over || busy, busy, busyLabel: "Saving…" }} secondary={{ label: copied ? "Copied" : "Copy", onClick: copy, disabled: !body.trim() }} />}>
      <div className="space-y-6">
        <section className="space-y-3" aria-label="Draft">
          <div className="flex items-baseline justify-between gap-3">
            <SectionHeading>{kind === "outreach" ? "First message" : kind === "thankyou" ? "Thank-you" : "Follow-up"}{thread.position && <span className="font-mono text-xs font-normal normal-case tracking-normal text-jh-mute">{thread.position}</span>}</SectionHeading>
            <button type="button" onClick={draft} disabled={drafting} className="btn-secondary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {drafting ? "Drafting…" : body ? "Draft again" : "Draft"}</button>
          </div>
          <textarea className="field resize-none text-[15px]" rows={7} value={body} onChange={(e) => setBody(e.target.value)} placeholder={`Hi ${contact.name.split(" ")[0]} —`} aria-label="Message" aria-invalid={over || undefined} />
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs text-jh-mute">LinkedIn connection requests cap at {LIMIT} characters.</p>
            <span className={`font-mono text-xs tabular-nums ${over ? "text-jh-red" : "text-jh-mute"}`} role={over ? "alert" : undefined}>{body.length} / {LIMIT}</span>
          </div>
          {body && !drafting && <MarkerAudit text={body} onClean={setBody} />}
          {copied && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Copied — paste it on LinkedIn, then mark it sent.</p>}
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        </section>

        <section className="space-y-3" aria-label="Thread">
          <SectionHeading count={history.length}>Thread</SectionHeading>
          {history.length === 0 ? <p className="text-sm text-jh-mute">You haven&rsquo;t written to {contact.name.split(" ")[0]} yet.</p> : (
            <ol className="rows">
              {history.map((t) => (
                <li key={t.id} className="row grid-cols-[5.5rem_minmax(0,1fr)]">
                  <Mono className="pt-1">{fmtDate(t.at)}</Mono>
                  <div className="min-w-0">
                    <p className="text-sm"><span className="font-display font-semibold text-jh-ink">{t.direction === "out" ? "You" : contact.name.split(" ")[0]}</span> <span className="text-jh-mute">· {t.kind}{t.replyType ? ` · ${t.replyType}` : ""}</span></p>
                    {t.body && <p className="mt-1 whitespace-pre-wrap text-sm text-jh-body">{t.body}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        {contact.linkedin && <p className="text-xs text-jh-mute">LinkedIn: <a href={contact.linkedin} target="_blank" rel="noopener noreferrer" className="underline decoration-jh-line-2 underline-offset-2 hover:decoration-jh-ink">{contact.linkedin}</a></p>}
      </div>
    </Sheet>
  );
}

export { Copy };

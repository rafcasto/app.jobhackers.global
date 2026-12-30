"use client";

import MarkerAudit from "./kit/MarkerAudit";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Sparkles } from "lucide-react";
import { Sheet, SheetFooter, useSheetSlot } from "@/components/tracker/Sheet";
import { createDoc, paths } from "@/lib/firestore/db";
import { paths as p2, useLiveDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Thread } from "@/lib/pipeline/cadence";
import { CONTACT_TYPE_LABEL } from "@/lib/pipeline/stages";
import type { Touch, Workbook } from "@/lib/pipeline/types";
import { runMode } from "@/lib/modes/client";
import { PROVIDER_LABEL, connectedAccounts, senderLabel, sendingAccount, type MailProvider, type MailboxSettings } from "@/lib/mail/types";
import { isEmail, replySubject } from "@/lib/mail/mime";
import { sendMail } from "@/lib/mail/client";
import { followupAsk, isCold, nudgeChannel, nudgeMode, splitSubject } from "@/lib/pipeline/followupDraft";
import { Mono, fmtDate } from "./shared";
import { ToolsWord as Word } from "@/components/pipeline/Words";

const LIMIT = 300;
const KIND_LABEL: Record<string, string> = { outreach: "First message", thankyou: "Thank-you", followup: "Follow-up" };

export interface ComposerProps {
  thread: Thread;
  pipeline: Pipeline;
  onClose: () => void;
  /** In the page's flow, under the row that opened it: its own action row, no dialog. Off: the body of a Sheet, which carries the actions in its footer. */
  inline?: boolean;
  /** Start writing as soon as it opens — the member pressed "Draft nudge", so a draft is what they asked for. */
  autoDraft?: boolean;
  /** Text to open with: what the member left here earlier in this visit. */
  initialBody?: string;
  /** Called once on close with the text left behind ("" once it is sent), so reopening the row brings it back. */
  onStash?: (body: string) => void;
  /** The application's other contacts; pressing one moves the composer to them. */
  others?: Thread[];
  onSwitch?: (thread: Thread) => void;
  className?: string;
}

// The composer: who it goes to, a draft, and the thread so far. The draft is career-ops' own: a first message is
// contacto (≤300 characters, LinkedIn); a nudge on a thread that already has one is followup Step 3 — an email with a
// subject line when there is an address to write to, the 300-character LinkedIn form when there isn't, a new angle on
// the second, and none at all once an Applied row is cold (lib/pipeline/followupDraft.ts).
// With a mailbox linked (Config › Email) and an address for the contact, Send emails it from the member's own
// account — on their click only — and records it. Without one: Copy, paste on LinkedIn, Mark sent.
export function Composer({ thread, pipeline, onClose, inline = false, autoDraft = false, initialBody = "", onStash, others = [], onSwitch, className = "" }: ComposerProps) {
  const { contact, application } = thread;
  const first = contact.name.split(" ")[0];
  const kind: Touch["kind"] = thread.nextKind ?? "followup";
  const [body, setBody] = useState(initialBody);
  // Drafting from the first paint when the draft starts by itself, so the box never flashes empty.
  const [drafting, setDrafting] = useState(autoDraft && !initialBody && !!pipeline.user && !isCold(thread));
  /** What "Draft again" replaced, kept so one click brings it back. */
  const [previous, setPrevious] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: workbook, loading: workbookLoading } = useLiveDoc<Workbook>(pipeline.uid ? p2.workbook(pipeline.uid) : null);
  const { data: mailbox } = useLiveDoc<MailboxSettings>(pipeline.uid ? p2.mailbox(pipeline.uid) : null);
  const accounts = connectedAccounts(mailbox).filter((a) => !a.account.needsReconnect);
  const [provider, setProvider] = useState<MailProvider | null>(null);
  const from = accounts.find((a) => a.provider === provider) ?? sendingAccount(mailbox);
  // The contact's latest email on this mailbox: Send continues that thread (the server picks the same one).
  const lastMail = from ? [...thread.touches].filter((t) => t.mail?.provider === from.provider).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0]?.mail ?? null : null;
  const [to, setTo] = useState(contact.email ?? "");
  const [subject, setSubject] = useState(application ? `${application.role} — ${kind === "thankyou" ? "thank you" : "following up"}` : "Quick hello");
  const viaEmail = !!from;
  // career-ops' followup: email when there is an address to write to, LinkedIn (≤300 characters) when there isn't.
  const mode = nudgeMode(thread);
  const channel = mode === "outreach" ? "linkedin" : nudgeChannel(viaEmail ? isEmail(to) || !!contact.email : !!contact.email);
  const capped = channel === "linkedin";
  const over = capped && body.length > LIMIT;
  const cold = isCold(thread);
  const [sent, setSent] = useState(false);
  // The whole thread is open in a sheet (it has the room); in the page it starts as its latest line.
  const [showThread, setShowThread] = useState(!inline);

  const history = useMemo(() => [...thread.touches].sort((a, b) => b.at.localeCompare(a.at)), [thread.touches]);
  const latest = history[0] ?? null;

  const wrap = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  // The box grows with the message: no scrollbar inside a scrolling page.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [body]);
  // Opening in the page: bring it into view and put the cursor in the message.
  useEffect(() => {
    if (!inline) return;
    wrap.current?.scrollIntoView({ block: "nearest" });
    area.current?.focus({ preventScroll: true });
  }, [inline]);

  // Hand the text back on close, so a row closed by accident (or by opening another) keeps its draft.
  const finished = useRef(false);
  const leave = useRef({ body, onStash });
  useEffect(() => { leave.current = { body, onStash }; });
  useEffect(() => {
    const kept = leave;
    return () => { kept.current.onStash?.(finished.current ? "" : kept.current.body); };
  }, []);

  async function write(replaced: string) {
    if (!pipeline.user) return;
    try {
      const token = await pipeline.user.getIdToken();
      const profile = { narrative: workbook?.contact, language: workbook?.language, headline: workbook?.headline, story: workbook?.story, competencies: workbook?.competencies, trueNorth: { roles: workbook?.roles }, "voice-dna": workbook?.["voice-dna"] };
      if (mode === "outreach") {
        const ask = [
          `Write the first message to ${contact.name} (${CONTACT_TYPE_LABEL[contact.type]}${contact.title ? `, ${contact.title}` : ""}) at ${contact.company}.`,
          application ? `Application: ${application.role}, current status ${application.state}, score ${application.score ?? "unscored"}.` : "",
        ].filter(Boolean).join("\n");
        await runMode({ token, mode: "outreach", messages: [{ role: "user", content: ask }], context: profile }, (chunk) => setBody((b) => b + chunk));
        return;
      }
      // Step 3 quotes a proof point from cv.md, so the CV and the proof points ride along.
      let raw = "";
      await runMode({ token, mode: "followup", messages: [{ role: "user", content: followupAsk(thread, channel, pipeline.today) }], context: { ...profile, proof: workbook?.proof, "master-cv": workbook?.["master-cv"] } }, (chunk) => {
        raw += chunk;
        const draft = splitSubject(raw);
        if (draft.pending) return;
        // Sending from here: the subject goes in its own line (a reply keeps its thread's). Copying out: it stays on top of the text.
        if (draft.subject && viaEmail && !lastMail) setSubject(draft.subject);
        setBody(draft.subject && !viaEmail ? `Subject: ${draft.subject}\n\n${draft.body}` : draft.body);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't draft.");
      // Nothing came back: the member's own text returns rather than an empty box.
      if (replaced) { setBody((b) => b || replaced); setPrevious(null); }
    } finally { setDrafting(false); }
  }

  function draft() {
    const replaced = body.trim() ? body : "";
    setPrevious(replaced || null);
    setDrafting(true); setError(null); setBody("");
    void write(replaced);
  }

  // "Draft nudge" starts the draft itself, once the member's voice and story have loaded (the draft is written from them).
  const started = useRef(false);
  useEffect(() => {
    if (!autoDraft || cold || initialBody || started.current || workbookLoading || !pipeline.user) return;
    started.current = true;
    void write("");
    // Runs once, when the workbook arrives; `write` reads the state of that render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workbookLoading]);

  async function copy() {
    try { await navigator.clipboard.writeText(body); setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { setError("Couldn't copy — select the text and copy it."); }
  }

  async function send() {
    if (!pipeline.user || !from) return;
    setBusy(true); setError(null);
    try {
      await sendMail(pipeline.user, { provider: from.provider, to: to.trim(), subject: subject.trim(), body: body.trim(), contactId: contact.id, applicationId: application?.id ?? null, kind, at: pipeline.today });
      finished.current = true;
      setSent(true);
      setTimeout(onClose, 900);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't send."); setBusy(false); }
  }

  async function markSent() {
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try {
      await createDoc(paths.touches(pipeline.uid), { contactId: contact.id, applicationId: application?.id ?? null, direction: "out", kind, at: pipeline.today, body: body.trim(), replyType: null });
      finished.current = true;
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); setBusy(false); }
  }

  const empty = !body.trim();
  const toBad = to.length > 0 && !isEmail(to);
  const cantSend = busy || sent || drafting || empty || !isEmail(to) || (!lastMail && !subject.trim());
  // Why Send is off, said once, next to the button — a disabled button alone doesn't say.
  const sendHint = !viaEmail || sent || busy ? null
    : !isEmail(to) ? (to ? "That address doesn't look right." : `Add ${first}'s email address to send.`)
    : !lastMail && !subject.trim() ? "Add a subject to send."
    : null;
  const sendLabel = sent ? "Sent" : `Send from ${senderLabel(from?.provider ?? "imap", from?.account.email ?? "")}`;

  const sheetFooter = viaEmail
    ? <SheetFooter primary={{ label: sendLabel, onClick: send, disabled: cantSend, busy, busyLabel: <Word k="tools.composer.sending" /> }} secondary={{ label: <Word k="tools.composer.mark-sent-sent-elsewhere" />, onClick: markSent, disabled: busy || drafting || empty }} />
    : <SheetFooter primary={{ label: <Word k="tools.composer.mark-sent" />, onClick: markSent, disabled: over || busy || drafting, busy, busyLabel: <Word k="tools.composer.saving" /> }} secondary={{ label: copied ? <Word k="tools.composer.copied" /> : <Word k="tools.composer.copy" />, onClick: copy, disabled: empty || drafting }} />;
  useSheetSlot(inline ? null : sheetFooter, !inline && !empty);

  const headRow = "flex min-h-10 items-center gap-3 border-b border-jh-line px-3";
  const headLabel = "w-14 shrink-0 text-xs font-medium text-jh-mute";
  const headInput = "h-10 min-w-0 flex-1 bg-transparent text-sm text-jh-ink outline-none placeholder:text-jh-mute";

  const content = (
    <div className="space-y-4">
      {/* Who and what, then the one thing the AI does here. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="fl-eyebrow">{KIND_LABEL[kind] ?? <Word k="tools.composer.message" />}{thread.position ? ` · ${thread.position.replace(/^follow-up\s*/i, "")}` : ""}</p>
          {inline && <p className="mt-1 truncate font-display text-sm font-semibold leading-tight text-jh-ink">To {contact.name} <span className="font-body text-xs font-normal text-jh-mute">· {contact.title || CONTACT_TYPE_LABEL[contact.type]}</span></p>}
        </div>
        <span className="flex shrink-0 items-center gap-1">
          {previous && !drafting && <button type="button" onClick={() => { setBody(previous); setPrevious(null); }} className="fl-link"><Word k="tools.composer.bring-back-my-text" /></button>}
          {!cold && <button type="button" onClick={draft} disabled={drafting} className="fl-btn"><Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /> {drafting ? <Word k="tools.composer.drafting" /> : empty ? <Word k="tools.composer.draft-it-for-me" /> : <Word k="tools.composer.draft-again" />}</button>}
        </span>
      </div>
      {/* career-ops' cold rule: no further draft, three ways on. Writing one by hand stays possible. */}
      {cold && <p className="!mt-2 max-w-prose text-xs text-jh-body">{thread.followups} follow-up{thread.followups === 1 ? "" : "s"}{" "}<Word k="tools.composer.sent-with-no-reply-so-there" /></p>}
      {others.length > 0 && onSwitch && (
        <p className="!mt-2 flex flex-wrap items-center gap-x-1 text-xs text-jh-mute"><Word k="tools.composer.or-write-to" />{" "}{others.map((o) => <button key={o.contact.id} type="button" onClick={() => onSwitch(o)} className="font-medium text-jh-ink underline decoration-jh-line-2 underline-offset-2 hover:decoration-jh-ink">{o.contact.name}</button>)}</p>
      )}

      {/* One white surface, like a letter: the address lines sit quietly above the message, which is the part that matters. */}
      <div className="overflow-hidden rounded-sm border border-jh-line-2 bg-white shadow-jh-1 transition-colors duration-200 ease-out focus-within:border-jh-red focus-within:ring-2 focus-within:ring-jh-red/15">
        {viaEmail && (<>
          <label className={headRow}>
            <span className={headLabel}><Word k="tools.composer.to" /></span>
            <input className={`${headInput} ${toBad ? "text-jh-red" : ""}`} type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder={`${first}'s email address`} aria-invalid={toBad || undefined} />
          </label>
          <label className={headRow}>
            <span className={headLabel}><Word k="tools.composer.from" /></span>
            {accounts.length > 1
              ? <select className={`${headInput} cursor-pointer`} value={from.provider} onChange={(e) => setProvider(e.target.value as MailProvider)}>{accounts.map((a) => <option key={a.provider} value={a.provider}>{a.account.email} · {PROVIDER_LABEL[a.provider]}</option>)}</select>
              : <span className="min-w-0 flex-1 truncate text-sm text-jh-body">{from.account.email}</span>}
          </label>
          <label className={headRow}>
            <span className={headLabel}><Word k="tools.composer.subject" /></span>
            {lastMail
              ? <span className="min-w-0 flex-1 truncate text-sm text-jh-body" title="Goes into the same email thread">{replySubject(lastMail.subject)} <span className="text-xs text-jh-mute"><Word k="tools.composer.same-thread" /></span></span>
              : <input className={headInput} value={subject} onChange={(e) => setSubject(e.target.value)} />}
          </label>
        </>)}
        <textarea ref={area} className="block w-full resize-none border-0 bg-transparent px-3 py-3 font-body text-ui leading-relaxed text-jh-ink outline-none placeholder:text-jh-mute" rows={6} value={body} onChange={(e) => setBody(e.target.value)} readOnly={drafting}
          placeholder={drafting ? `Writing to ${first} from your thread and your voice…` : `Hi ${first} —`} aria-label="Message" aria-busy={drafting || undefined} aria-invalid={over || undefined} />
      </div>

      <div className="!mt-2 flex items-baseline justify-between gap-3 text-xs text-jh-mute">
        <p>{viaEmail ? (capped ? <><Word k="tools.composer.no-address-for-yet-this-is" v={{ first, limit: String(LIMIT) }} /></> : "Read it once before it goes. It sends in your name.") : capped ? <><Word k="tools.composer.linkedin-connection-requests-cap-at-characters" v={{ limit: String(LIMIT) }} />{" "}<a href="/settings#s-mail" className="link text-xs"><Word k="tools.composer.connect-your-email" /></a>{" "}<Word k="tools.composer.to-send-from-here" /></> : <><Word k="tools.composer.an-email-its-subject-on-top" />{" "}<a href="/settings#s-mail" className="link text-xs"><Word k="tools.composer.connect-your-email" /></a>{" "}<Word k="tools.composer.to-send-from-here" /></>}</p>
        {capped
          ? <span className={`shrink-0 font-mono tabular-nums ${over ? "font-semibold text-jh-red" : ""}`} role={over ? "alert" : undefined}>{body.length} / {LIMIT}</span>
          : <span className="shrink-0 font-mono tabular-nums">{body.trim() ? body.trim().split(/\s+/).length : 0} words</span>}
      </div>

      {body && !drafting && <MarkerAudit text={body} onClean={setBody} />}

      {inline && (
        <div className="flex flex-wrap items-center gap-2">
          {viaEmail ? (<>
            <button type="button" onClick={send} disabled={cantSend} className="fl-btn-primary">{busy ? <Word k="tools.composer.sending" /> : sendLabel}</button>
            <button type="button" onClick={markSent} disabled={busy || drafting || empty} className="fl-btn" title="You sent it somewhere else — record it without emailing"><Word k="tools.composer.mark-sent" /></button>
            <button type="button" onClick={copy} disabled={empty || drafting} className="fl-link"><Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /> {copied ? <Word k="tools.composer.copied" /> : <Word k="tools.composer.copy" />}</button>
          </>) : (<>
            {/* Two steps, in order: copy it out, then record it. The red button is the step you're on. */}
            <button type="button" onClick={copy} disabled={empty || drafting} className={copied ? "fl-btn" : "fl-btn-primary"}><Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /> {copied ? <Word k="tools.composer.copied" /> : <Word k="tools.composer.copy-message" />}</button>
            <button type="button" onClick={markSent} disabled={over || busy || drafting} className={copied ? "fl-btn-primary" : "fl-btn"}>{busy ? <Word k="tools.composer.saving" /> : <Word k="tools.composer.mark-sent" />}</button>
          </>)}
          <button type="button" onClick={onClose} className="fl-link ml-auto">{empty ? <Word k="tools.composer.close" /> : <Word k="tools.composer.close-keeps-this-draft" />}</button>
        </div>
      )}
      {sendHint && inline && <p className="!mt-2 text-xs text-jh-mute">{sendHint}</p>}
      {copied && <p role="status" className="flex items-center gap-2 text-xs text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}<Word k="tools.composer.copied-paste-it" />{" "}{capped ? <Word k="tools.composer.on-linkedin" /> : <Word k="tools.composer.into-your-mail" />}<Word k="tools.composer.then-mark-it-sent" /></p>}
      {sent && <p role="status" className="flex items-center gap-2 text-xs text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}<Word k="tools.composer.sent-from" />{" "}{from?.account.email}<Word k="tools.composer.replies-will-show-up-under-replies" /></p>}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}

      {/* The thread so far: its latest line is the context a nudge needs; the rest opens on request. */}
      <section className="border-t border-jh-line pt-3" aria-label="Thread">
        {history.length === 0 ? <p className="text-xs text-jh-mute"><Word k="tools.composer.you-havent-written-to-yet" v={{ first }} /></p> : (<>
          <button type="button" onClick={() => setShowThread(!showThread)} aria-expanded={showThread} className="flex w-full items-center gap-2 rounded-sm text-left text-xs text-jh-mute hover:text-jh-ink">
            <span className="fl-eyebrow shrink-0">Thread <span className="font-mono font-normal tracking-normal">{history.length}</span></span>
            {!showThread && latest && <span className="min-w-0 flex-1 truncate">{latest.direction === "out" ? "You" : first} · {fmtDate(latest.at)}{latest.body ? ` — ${latest.body}` : ""}</span>}
            <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform duration-200 ease-out ${showThread ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
          </button>
          {showThread && (
            <ol className="mt-2 space-y-3">
              {history.map((t) => (
                <li key={t.id} className="text-sm">
                  <p className="text-xs text-jh-mute"><span className="font-display font-semibold text-jh-ink">{t.direction === "out" ? "You" : first}</span> · <Mono>{fmtDate(t.at)}</Mono> · {t.kind}{t.replyType ? ` · ${t.replyType}` : ""}{t.mail ? ` · ${PROVIDER_LABEL[t.mail.provider]}` : ""}</p>
                  {t.body && <p className="mt-1 max-w-prose whitespace-pre-wrap text-jh-body">{t.body}</p>}
                </li>
              ))}
            </ol>
          )}
        </>)}
        {contact.linkedin && <p className="mt-3 truncate text-xs text-jh-mute"><Word k="tools.composer.linkedin" />{" "}<a href={contact.linkedin} target="_blank" rel="noopener noreferrer" className="underline decoration-jh-line-2 underline-offset-2 hover:decoration-jh-ink">{contact.linkedin}</a></p>}
      </section>
    </div>
  );

  if (!inline) return content;
  // A tinted well under the row, its text on the row's own text column; the message keeps a readable measure.
  return (
    <div ref={wrap} role="group" aria-label={`Message to ${contact.name}`} className={`scroll-my-24 border-t border-jh-line bg-jh-mist/40 px-4 py-4 motion-safe:animate-sheet-in ${className}`}>
      <div className="max-w-[64ch]">{content}</div>
    </div>
  );
}

/** The composer as a docked sheet — where there is no row to open it under (Today's queue). */
export default function ComposerSheet({ thread, pipeline, onClose }: { thread: Thread; pipeline: Pipeline; onClose: () => void }) {
  const { contact, application } = thread;
  return (
    <Sheet title={contact.name} eyebrow={`${contact.company} · ${CONTACT_TYPE_LABEL[contact.type]}`} description={application ? `${application.role} · ${application.state}` : undefined} size="lg" dock="right" onClose={onClose}>
      <Composer thread={thread} pipeline={pipeline} onClose={onClose} />
    </Sheet>
  );
}

export { Copy };

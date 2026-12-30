"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Send } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { runMode, type ModeMessage } from "@/lib/modes/client";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { postingContext } from "./DraftSheet";
import { KitWord as Word } from "@/components/pipeline/Words";

const AUDIENCES = [
  { key: "recruiter-screen", label: "Recruiter screen", help: "fit, comp, logistics, timeline" },
  { key: "hiring-manager", label: "Hiring manager", help: "why this role, scope, first 90 days, leadership" },
  { key: "peer-tech", label: "Technical / peer", help: "depth on the stack, design, collaboration" },
  { key: "panel-mixed", label: "Mixed panel", help: "everything, fast, with hand-offs" },
] as const;

// career-ops' interview/practice: a mock round, one question at a time, feedback after each answer, a summary
// at the end. The one multi-turn mode — a role with a protocol, not a persona. The transcript saves to the row.
export default function PracticeSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]["key"]>("hiring-manager");
  const [messages, setMessages] = useState<ModeMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages]);
  const started = messages.length > 0;
  const ended = started && /\*\*Session summary\*\*/i.test(messages[messages.length - 1]?.content ?? "");

  async function send(text: string) {
    if (!pipeline.user || busy) return;
    setError(null); setBusy(true); setDraft("");
    const next: ModeMessage[] = [...messages, { role: "user", content: text }, { role: "assistant", content: "" }];
    setMessages(next);
    try {
      const token = await pipeline.user.getIdToken();
      await runMode({ token, mode: "practice", messages: next.slice(0, -1), context: workbook ?? {} }, (c) => setMessages((m) => { const copy = [...m]; const last = copy[copy.length - 1]; copy[copy.length - 1] = { ...last, content: last.content + c }; return copy; }));
    } catch (e) { setError(e instanceof Error ? e.message : "The interviewer didn't answer."); setMessages((m) => m.slice(0, -2)); }
    finally { setBusy(false); }
  }

  function start() {
    const a = AUDIENCES.find((x) => x.key === audience)!;
    void send(`Mock interview. Round: ${a.label} (${audience}) — ${a.help}. ${postingContext(app)}${app.interviewPrep ? `\n\nMy prep for this process:\n${app.interviewPrep.slice(0, 6_000)}` : ""}\n\nStart with your first question.`);
  }

  const transcript = () => [`## Practice — ${app.company} · ${AUDIENCES.find((x) => x.key === audience)?.label} · ${pipeline.today}`, "", ...messages.slice(1).map((m) => m.role === "user" ? `**Me:** ${m.content}` : `**Interviewer:**\n\n${m.content}`)].join("\n\n");
  async function save() {
    if (!pipeline.uid || messages.length < 2) return;
    try { await patchDoc(paths.application(pipeline.uid, app.id), { practice: [app.practice, transcript()].filter(Boolean).join("\n\n---\n\n") }); setSaved(true); setTimeout(() => setSaved(false), 2500); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); }
  }

  return (
    <Sheet title={<Word k="kit.practice.practice" v={{ company: app.company }} />} eyebrow={`Tracker · ${app.role}`} size="lg" dock="right" onClose={onClose} dirty={started && !saved}
      description={<Word k="kit.practice.a-mock-round-one-question-at" />}
      footer={!started
        ? <SheetFooter primary={{ label: <Word k="kit.practice.start-the-round" />, onClick: start, disabled: busy || !workbook?.["master-cv"]?.cv?.trim() }} secondary={{ label: <Word k="kit.practice.cancel" />, onClick: onClose }} />
        : <div className="space-y-2">
            <div className="flex items-end gap-2">
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} placeholder={ended ? "The round is over — save it, or start another." : "Your answer…"} disabled={busy || ended} aria-label="Your answer" className="field resize-none text-ui"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && draft.trim()) { e.preventDefault(); void send(draft.trim()); } }} />
              <button type="button" onClick={() => draft.trim() && void send(draft.trim())} disabled={busy || ended || !draft.trim()} aria-label="Send" className="btn-primary h-11 w-11 shrink-0 !px-0"><Send className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {!ended && <button type="button" onClick={() => void send("end")} disabled={busy} className="quiet"><Word k="kit.practice.end-the-round" /></button>}
              <button type="button" onClick={save} disabled={messages.length < 2 || busy} className="btn-secondary btn-sm">{saved ? <Word k="kit.practice.saved" /> : <Word k="kit.practice.save-transcript-to-this-row" />}</button>
              {saved && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}<Word k="kit.practice.saved" /></p>}
            </div>
          </div>}>
      <div className="space-y-5" aria-live="polite">
        {!started && (
          <div>
            <label className="label" htmlFor="pr-aud"><Word k="kit.practice.which-round" /></label>
            <select id="pr-aud" className="field h-11 py-0" value={audience} onChange={(e) => setAudience(e.target.value as typeof audience)}>{AUDIENCES.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}</select>
            <p className="mt-1 text-xs text-jh-mute">{AUDIENCES.find((x) => x.key === audience)?.help}.{app.interviewPrep ? <>{" "}<Word k="kit.practice.the-interviewer-has-read-your-prep" /></> : <>{" "}<Word k="kit.practice.build-the-prep-first-and-the" /></>}</p>
          </div>
        )}
        {messages.slice(1).map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="rounded-md bg-jh-mist px-4 py-3"><p className="section-label mb-1">You</p><p className="whitespace-pre-wrap text-ui text-jh-ink">{m.content}</p></div>
          ) : (
            <div key={i} className="prose prose-sm max-w-none text-jh-body prose-headings:font-display prose-headings:text-jh-ink prose-strong:text-jh-ink">
              {m.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown> : <p className="flex items-center gap-2 text-sm text-jh-mute not-prose"><span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-hidden /> …</p>}
            </div>
          ))}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        <div ref={endRef} />
      </div>
    </Sheet>
  );
}

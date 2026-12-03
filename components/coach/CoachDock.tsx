"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { usePathname } from "next/navigation";
import { Maximize2, Minimize2, Send } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Sheet } from "@/components/tracker/Sheet";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { coachPageOf } from "@/lib/nav";
import { findPage } from "@/lib/compass/sections";
import type { CoachMessage, Workbook } from "@/lib/pipeline/types";
import { streamCoach } from "./client";

// One conversation, two sizes (DESIGN_SYSTEM_JOBHACKING.md §12). Haiku streams; the member's
// block is the only box; the transcript is prose. Red on the panel: Send and an error. Nothing else.
export default function CoachDock({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();
  const page = coachPageOf(pathname);
  const pageDef = findPage(page);
  const { user } = useAuth();
  const { data: workbook } = useLiveDoc<Workbook>(user ? paths.workbook(user.uid) : null);
  const [wide, setWide] = useState(false);
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages]);

  async function send() {
    const text = draft.trim();
    if (!text || busy || !user) return;
    setDraft(""); setError(null); setBusy(true);
    const next: CoachMessage[] = [...messages, { role: "user", content: text }, { role: "assistant", content: "" }];
    setMessages(next);
    try {
      const token = await user.getIdToken();
      await streamCoach({ token, task: "chat", page, messages: next.slice(0, -1), context: workbook ?? {} }, (chunk) => {
        setMessages((m) => { const copy = [...m]; const last = copy[copy.length - 1]; copy[copy.length - 1] = { ...last, content: last.content + chunk }; return copy; });
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The coach couldn't answer. Try again.");
      setMessages((m) => m.slice(0, -1));
    } finally { setBusy(false); }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  }

  const title = pageDef ? `${pageDef.label}` : page === "today" ? "Today" : page.charAt(0).toUpperCase() + page.slice(1);

  return (
    <Sheet
      title="Your coach"
      eyebrow={`Coach · ${title}`}
      dock={wide ? "wide" : "right"}
      onClose={(reason) => { if (reason === "esc" && wide) { setWide(false); return; } onClose(); }}
      headerActions={
        <button type="button" onClick={() => setWide((w) => !w)} aria-pressed={wide} aria-label={wide ? "Dock the coach" : "Expand the coach"} className="icon-btn icon-btn-tight hidden sm:inline-grid">
          {wide ? <Minimize2 className="h-5 w-5" strokeWidth={1.5} aria-hidden /> : <Maximize2 className="h-5 w-5" strokeWidth={1.5} aria-hidden />}
        </button>
      }
      bodyClassName={wide ? "lg:px-0" : ""}
      footer={
        <div className={wide ? "mx-auto max-w-2xl" : ""}>
          <div className="flex items-end gap-2">
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} rows={2} placeholder={`Ask about your ${title.toLowerCase()}…`}
              className="field resize-none text-[15px]" aria-label="Message your coach" disabled={busy} />
            <button type="button" onClick={() => void send()} disabled={busy || !draft.trim()} aria-label="Send" className="btn-primary h-11 w-11 shrink-0 !px-0">
              <Send className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            </button>
          </div>
          <p className="mt-2 text-xs text-jh-mute">Drafts only. Your coach never sends a message or changes a status for you.</p>
        </div>
      }
    >
      <div className={`space-y-6 ${wide ? "mx-auto max-w-2xl" : ""}`} aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="font-semibold text-jh-ink text-base">{pageDef ? pageDef.intro : "What's on your mind?"}</p>
            <p className="max-w-prose text-sm text-jh-mute">Ask for a draft, a second opinion on a score, or what to say to a recruiter who went quiet. The coach reads what you've written on this page.</p>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="rounded-md bg-jh-mist px-4 py-3">
              <p className="section-label mb-1">You</p>
              <p className="whitespace-pre-wrap text-[15px] text-jh-ink">{m.content}</p>
            </div>
          ) : (
            <div key={i} className={`prose ${wide ? "text-base leading-[1.75]" : "prose-sm"} max-w-none text-jh-body prose-headings:font-display prose-headings:text-jh-ink prose-strong:text-jh-ink prose-a:text-jh-red`}>
              {m.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown> : (
                <p className="flex items-center gap-2 text-sm text-jh-mute not-prose"><span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-hidden /> Thinking…</p>
              )}
            </div>
          ),
        )}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        <div ref={endRef} />
      </div>
    </Sheet>
  );
}

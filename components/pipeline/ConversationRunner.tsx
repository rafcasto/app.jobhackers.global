"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { runMode } from "@/lib/modes/client";
import type { ToolDef } from "@/lib/modes/tools";
import type { Workbook } from "@/lib/pipeline/types";
import { Report } from "./shared";
import { ToolsWord as Word } from "@/components/pipeline/Words";

type Turn = { role: "user" | "assistant"; content: string };
const START = "Start the interview.";
const DONE = "That's everything I have — show me the Step 5 preview.";

// career-ops' interview (modes/interview.md): the mode asks one question at a time, the member answers, and it ends
// at Step 5's preview — the exact changes to cv.md and the profile — which the member applies themselves. Nothing is
// written for you. The conversation lives on this page only; leaving it ends the interview.
export default function ConversationRunner({ tool, user, workbook }: { tool: ToolDef; user: { getIdToken: () => Promise<string> } | null; workbook: Workbook | null }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [streaming, setStreaming] = useState("");
  const [answer, setAnswer] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(content: string) {
    if (!user || running || !content.trim()) return;
    const next: Turn[] = [...turns, { role: "user", content: content.trim() }];
    setTurns(next); setAnswer(""); setRunning(true); setError(null); setStreaming("");
    try {
      const token = await user.getIdToken();
      const text = await runMode({ token, mode: "tool", messages: next, context: workbook ?? {}, options: { toolId: tool.id } }, (c) => setStreaming((s) => s + c));
      setTurns([...next, { role: "assistant", content: text }]);
    } catch (e) {
      setTurns(turns); setAnswer(content);
      setError(e instanceof Error ? e.message : "The interview didn't answer.");
    } finally { setStreaming(""); setRunning(false); }
  }

  const shown = turns.filter((t, i) => !(i === 0 && t.content === START));
  const started = turns.length > 0;
  return (
    <div className="space-y-3">
      {!started ? (
        <button type="button" onClick={() => send(START)} disabled={running || !user} className="btn-secondary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.talk.start-the-interview" /></button>
      ) : (
        <ol className="space-y-3" aria-label="Interview">
          {shown.map((t, i) => (
            <li key={i} className={t.role === "assistant" ? "rounded-sm border border-jh-line p-4" : "ml-8 rounded-sm bg-jh-mist p-3 text-sm text-jh-body whitespace-pre-wrap"}>
              {t.role === "assistant" ? <Report markdown={t.content} /> : t.content}
            </li>
          ))}
          {running && <li className="rounded-sm border border-jh-line p-4">{streaming ? <Report markdown={streaming} /> : <p className="text-jh-mute animate-pulse"><Word k="tools.talk.thinking" /></p>}</li>}
        </ol>
      )}
      {started && !running && (
        <form onSubmit={(e) => { e.preventDefault(); void send(answer); }} className="space-y-2">
          <label className="label" htmlFor={`conv-${tool.id}`}><Word k="tools.talk.your-answer" /></label>
          <textarea id={`conv-${tool.id}`} className="field" rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(answer); } }} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!answer.trim()} className="btn-primary btn-sm"><Word k="tools.talk.answer" /></button>
            <button type="button" onClick={() => send(DONE)} className="btn-secondary btn-sm"><Word k="tools.talk.finish-show-the-changes" /></button>
            <button type="button" onClick={() => { setTurns([]); setAnswer(""); setError(null); }} className="quiet text-sm"><Word k="tools.talk.start-over" /></button>
            <span className="text-xs text-jh-mute">Nothing is saved until you paste it in</span>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
    </div>
  );
}

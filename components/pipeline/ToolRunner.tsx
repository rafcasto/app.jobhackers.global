"use client";

import { useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { runMode } from "@/lib/modes/client";
import type { ToolDef } from "@/lib/modes/tools";
import type { Workbook } from "@/lib/pipeline/types";
import { Report } from "./shared";
import { ToolsWord as Word } from "@/components/pipeline/Words";

// One career tool: its input (when it takes one), Run, the Markdown answer. `buildAsk` adds what the tool reads
// (the posting, the report, the pipeline); `after` renders follow-on actions under a finished answer.
export default function ToolRunner({ tool, user, workbook, buildAsk, saved, onDone, after }: {
  tool: ToolDef; user: { getIdToken: () => Promise<string> } | null; workbook: Workbook | null;
  buildAsk: (input: string) => string; saved?: string; onDone?: (text: string) => void; after?: (text: string) => ReactNode;
}) {
  const [input, setInput] = useState("");
  const [out, setOut] = useState(saved ?? "");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = !tool.input?.required || !!input.trim();

  async function run() {
    if (!user || !ready) return;
    setRunning(true); setError(null); setOut("");
    try {
      const token = await user.getIdToken();
      const text = await runMode({ token, mode: "tool", messages: [{ role: "user", content: buildAsk(input.trim()) }], context: workbook ?? {}, options: { toolId: tool.id } }, (c) => setOut((o) => o + c));
      onDone?.(text);
    } catch (e) { setError(e instanceof Error ? e.message : "The tool didn't complete."); }
    finally { setRunning(false); }
  }

  return (
    <div className="space-y-3">
      {tool.input && (
        <div>
          <label className="label" htmlFor={`tool-${tool.id}`}>{tool.input.label}</label>
          <textarea id={`tool-${tool.id}`} className="field" rows={4} value={input} onChange={(e) => setInput(e.target.value)} placeholder={tool.input.placeholder} />
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="button" onClick={run} disabled={running || !ready || !user} className="btn-secondary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {running ? <Word k="tools.run.running" /> : out ? <Word k="tools.run.run-again" /> : <Word k="tools.run.run" />}</button>
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {(out || running) && <div className="rounded-sm border border-jh-line p-4">{out ? <Report markdown={out} /> : <p className="text-jh-mute animate-pulse"><Word k="tools.run.working" /></p>}</div>}
      {out && !running && after?.(out)}
    </div>
  );
}

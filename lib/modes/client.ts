// The browser side of the modes: one POST, a stream of text back. A mode is a named, single-purpose
// task run against the member's own data — never a conversation.
export type Mode = "evaluate" | "tailor-cv" | "pdf" | "cover" | "answers" | "email" | "research" | "interview-prep" | "interview-plan" | "practice" | "debrief" | "redflags" | "offer-prep" | "negotiation" | "outreach" | "people" | "followup" | "classify-reply" | "compare" | "kit" | "tool" | "hunt";

export interface ModeMessage { role: "user" | "assistant"; content: string }

export interface ModeRequest {
  token: string;
  mode: Mode;
  messages: ModeMessage[];
  /** The member's own data the mode works from — profile, CV and story bank sections, as stored. */
  context: Record<string, unknown>;
  /** Mode options — today only the evaluation's focused sections (career-ops' "Evaluation options"). */
  options?: { evaluationSections?: string[]; toolId?: string };
}

/** POST to the mode and feed each text chunk to `onChunk`. Resolves with the full text. */
export async function runMode(req: ModeRequest, onChunk: (text: string) => void): Promise<string> {
  const res = await fetch("/api/modes", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${req.token}` },
    body: JSON.stringify({ mode: req.mode, messages: req.messages, context: req.context, ...(req.options ? { options: req.options } : {}) }),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail || `The mode answered ${res.status}.`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const text = decoder.decode(value, { stream: true });
    full += text;
    onChunk(text);
  }
  return full;
}

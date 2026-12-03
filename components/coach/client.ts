import type { CoachMessage } from "@/lib/pipeline/types";

export type CoachTask = "chat" | "outreach" | "classify-reply" | "evaluate" | "tailor-cv";

export interface CoachRequest {
  token: string;
  task: CoachTask;
  page: string;
  messages: CoachMessage[];
  /** The member's own data for this page — the system prompt's cached half. */
  context: Record<string, unknown>;
}

/** POST to the coach and feed each text chunk to `onChunk`. Resolves with the full text. */
export async function streamCoach(req: CoachRequest, onChunk: (text: string) => void): Promise<string> {
  const res = await fetch("/api/coach", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${req.token}` },
    body: JSON.stringify({ task: req.task, page: req.page, messages: req.messages, context: req.context }),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail || `The coach answered ${res.status}.`);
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

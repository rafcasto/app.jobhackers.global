import { isResponse } from "@/lib/server/auth";
import { requireEditor } from "@/lib/server/editor";
import { readEntries, saveEdits } from "@/lib/server/siteText";
import { MAX_CHANGES, findText, type TextChange } from "@/lib/text/registry";
import { parseText } from "@/lib/text/types";

export const runtime = "nodejs";

// The app's reworded text: read every edit; save drafts, publish or put originals back, one text or many together.

const answer = async (conflicts: string[] = []) => Response.json({ entries: await readEntries(), conflicts }, { headers: { "cache-control": "no-store" } });
const refuse = (why: string, status = 400) => new Response(why, { status });

export async function GET(req: Request) {
  const gate = await requireEditor(req);
  return isResponse(gate) ? gate : answer();
}

// { action, changes: [{ key, text, seen }] }. All are saved or none: `conflicts` names the texts someone else just changed.
export async function PUT(req: Request) {
  const gate = await requireEditor(req);
  if (isResponse(gate)) return gate;
  const body = await req.json().catch(() => null) as { action?: unknown; changes?: unknown } | null;
  if (body?.action !== "draft" && body?.action !== "publish") return refuse("Save a draft or publish?");
  // An editor left open since before this change sends one text on its own; it reads a refusal, not `conflicts`.
  const single = !Array.isArray(body.changes), sent = (single ? [body] : body.changes) as ({ key?: unknown; text?: unknown; seen?: unknown } | null)[];
  if (!sent.length || sent.length > MAX_CHANGES) return refuse(`Save between 1 and ${MAX_CHANGES} texts at a time.`);
  const changes: TextChange[] = [];
  for (const c of sent) {
    const def = findText(c?.key);
    if (!c || !def) return refuse("This text can't be edited.");
    const parsed = c.text === null ? { text: null } : parseText(def, c.text);
    if ("problem" in parsed) return refuse(single ? parsed.problem : `${def.where}: ${parsed.problem}`);
    changes.push({ key: c.key as string, text: parsed.text, seen: typeof c.seen === "number" ? c.seen : 0 });
  }
  if (new Set(changes.map((c) => c.key)).size !== changes.length) return refuse("The same text is in there twice.");
  const conflicts = await saveEdits(changes, body.action, gate.uid);
  return single && conflicts.length ? refuse("Someone else just changed this text. Reload the page to see their version.", 409) : answer(conflicts);
}

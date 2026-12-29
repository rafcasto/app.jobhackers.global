import { isResponse } from "@/lib/server/auth";
import { requireEditor } from "@/lib/server/editor";
import { readEntries, saveEdit } from "@/lib/server/siteText";
import { findText } from "@/lib/text/registry";
import { parseText } from "@/lib/text/types";

export const runtime = "nodejs";

// The app's reworded text: read every edit, save or drop a draft, publish one, put an original back.

const answer = async () => Response.json({ entries: await readEntries() }, { headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const gate = await requireEditor(req);
  return isResponse(gate) ? gate : answer();
}

export async function PUT(req: Request) {
  const gate = await requireEditor(req);
  if (isResponse(gate)) return gate;
  const body = await req.json().catch(() => null) as { key?: unknown; action?: unknown; text?: unknown; seen?: unknown } | null;
  const def = findText(body?.key);
  if (!body || !def) return new Response("This text can't be edited.", { status: 400 });
  if (body.action !== "draft" && body.action !== "publish") return new Response("Save a draft or publish?", { status: 400 });
  const parsed = body.text === null ? { text: null } : parseText(def, body.text);
  if ("problem" in parsed) return new Response(parsed.problem, { status: 400 });
  const saved = await saveEdit(body.key as string, body.action, parsed.text, typeof body.seen === "number" ? body.seen : 0, gate.uid);
  return saved ? answer() : new Response("Someone else just changed this text. Reload the page to see their version.", { status: 409 });
}

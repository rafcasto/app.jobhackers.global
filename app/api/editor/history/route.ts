import { isEmailKey } from "@/lib/access/siteEmails";
import { isResponse } from "@/lib/server/auth";
import { requireEditor } from "@/lib/server/editor";
import { readHistory } from "@/lib/server/siteText";
import { findText } from "@/lib/text/registry";

export const runtime = "nodejs";

// ?key=: a text's key, or email.<name>. What was published, when and by whom.
export async function GET(req: Request) {
  const gate = await requireEditor(req);
  if (isResponse(gate)) return gate;
  const key = new URL(req.url).searchParams.get("key") ?? "";
  if (!findText(key) && !(key.startsWith("email.") && isEmailKey(key.slice(6)))) return new Response("Which text?", { status: 400 });
  return Response.json({ versions: await readHistory(key) }, { headers: { "cache-control": "no-store" } });
}
